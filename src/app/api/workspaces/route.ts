import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { listMemberships, writeWorkspaceCookie } from '@/lib/workspace';
import { audit, ipFromRequest } from '@/lib/audit';
import { FEATURE_KEYS } from '@/lib/features';
import { SYSTEM_ROOT_SLUG } from '@/lib/lpp-token';
import { filterVisibleWorkspaces } from '@/lib/workspace-visibility.mjs';
import { canOpenOwnWorkspace } from '@/lib/workspace-create-gate.mjs';

export const runtime = 'nodejs';

function slugify(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'workspace';
}

export async function GET() {
  const session = await requireSession();
  const isElevated = session.isElevated === true; // drives only visibility filter — 2b
  // K12 · D97 (2026-08-16): `system-root` chỉ hiện khi đã kích hoạt SYSTEM.
  // Lọc ở SERVER — không lọc phía client thì payload vẫn đi qua dây (mở
  // devtools là thấy tên "System"). Ẩn triệt để bằng cơ chế, không may mắn.
  const rawMemberships = await listMemberships(session.sub);
  const memberships = filterVisibleWorkspaces(
    rawMemberships,
    (m) => m.workspace.slug,
    { isElevated, hiddenSlug: SYSTEM_ROOT_SLUG },
  );
  // D464 (Block 2a · cross-tenant removal): removed the SYSTEM all-workspaces
  // list — an elevated session no longer enumerates every tenant's workspace.
  const all: never[] = [];
  return NextResponse.json({ ok: true, memberships, all });
}

export async function POST(req: Request) {
  const session = await requireSession();
  // K11 (D95) · K13-FIX-1 ① (D121c): 3 đường mở cổng, 1 chỗ khai (workspace-create-gate.mjs).
  //   (a) SYSTEM bypass
  //   (b) đã có FOUNDER membership bất kỳ
  //   (c) chế độ 2: có Invite (workspaceId=NULL, acceptedByUserId=user, openedWorkspaceId=NULL,
  //       revokedAt=NULL) — mở ĐÚNG 1 workspace, sau đó set openedWorkspaceId ⇒ cổng đóng.
  const isElevated = session.isElevated === true;
  const founderMembership = isElevated ? null : await prisma.membership.findFirst({
    where: { userId: session.sub, role: 'FOUNDER' },
    select: { id: true },
  });
  const newWsInvite = (isElevated || founderMembership) ? null : await prisma.invite.findFirst({
    where: {
      workspaceId: null,
      acceptedByUserId: session.sub,
      openedWorkspaceId: null,
      revokedAt: null,
      invitedRole: 'FOUNDER',
    },
    orderBy: { createdAt: 'asc' },
    select: { code: true },
  });
  // Helper thuần yêu cầu `unopenedNewWsInviteId: number` — Invite dùng string PK (code),
  // ta chuyển thành cờ 1/null để canOpenOwnWorkspace so được (giá trị con số dương ⇒ có).
  const gate = canOpenOwnWorkspace({
    isElevated,
    hasFounderMembership: !!founderMembership,
    unopenedNewWsInviteId: newWsInvite ? 1 : null,
    inviteCode: newWsInvite?.code ?? null,
  });
  if (!gate || !gate.ok) {
    return NextResponse.json({ ok: false, error: 'not-authorized-to-create-workspace', hint: 'Chỉ FOUNDER (hoặc SYSTEM · hoặc người đã dùng lời mời chế độ "tự mở nhóm riêng") tạo được workspace mới.' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  if (!name) return NextResponse.json({ ok: false, error: 'name-required' }, { status: 400 });
  if (name.length < 2 || name.length > 60) return NextResponse.json({ ok: false, error: 'invalid-name' }, { status: 400 });

  let slug = slugify(name);
  let n = 1;
  while (await prisma.workspace.findUnique({ where: { slug } })) { slug = slugify(name) + '-' + (++n); }

  const hasAnyMembership = await prisma.membership.count({ where: { userId: session.sub } });
  const isFirstWorkspace = hasAnyMembership === 0;

  // KT K1d (D82): nhóm mới tự cấp toàn bộ FEATURE_KEYS ngay khi tạo — 6 công cụ là
  // đồ dùng nội bộ (D63), không phải hàng bán, opt-in per-workspace là ma sát vô ích.
  // Mastermind vẫn thu lại được qua /settings/feature-access. Cùng transaction để
  // không tạo được nhóm nửa vời (có workspace nhưng không có grant).
  // K13-FIX-1 ①: nếu vào bằng cổng (c), transaction phải KÈM set openedWorkspaceId để
  // cửa đóng lại ngay lập tức — hai người bấm cùng lúc chỉ 1 thắng (usedCount đã tăng ở accept).
  const ws = await prisma.$transaction(async (tx) => {
    const created = await tx.workspace.create({
      data: {
        slug, name, planTier: body.planTier || 'STANDARD', createdBy: session.sub,
        memberships: { create: { userId: session.sub, role: 'FOUNDER', canViewTeam: true, isDefault: isFirstWorkspace } },
      },
    });
    await tx.featureGrant.createMany({
      data: FEATURE_KEYS.map((featureKey) => ({ workspaceId: created.id, featureKey, grantedBy: session.sub })),
    });
    if (gate.reason === 'new-ws-invite' && newWsInvite) {
      // Đánh dấu invite đã dùng để mở nhóm — cổng (c) đóng cho user này.
      // updateMany + where openedWorkspaceId IS NULL ⇒ chống double-open nếu race.
      const upd = await tx.invite.updateMany({
        where: { code: newWsInvite.code, openedWorkspaceId: null, acceptedByUserId: session.sub },
        data: { openedWorkspaceId: created.id },
      });
      if (upd.count !== 1) throw new Error('invite-already-opened');
    }
    return created;
  });
  if (isFirstWorkspace) await writeWorkspaceCookie(ws.id);
  await audit(session, {
    action: 'WORKSPACE.CREATE',
    target: 'workspace',
    targetId: ws.id,
    meta: { name, slug, firstWorkspace: isFirstWorkspace, gateReason: gate.reason, inviteCode: gate.inviteCode ?? null },
    ip: ipFromRequest(req),
  });
  return NextResponse.json({ ok: true, workspace: ws });
}
