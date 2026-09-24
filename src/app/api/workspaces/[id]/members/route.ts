import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, checkApiRoleForWorkspace, hasAtLeast } from '@/lib/auth';
import { checkFounderPowerApiForWorkspace } from '@/lib/founder-powers-server';
import { audit, ipFromRequest } from '@/lib/audit';
import { canInviteRole } from '@/lib/invite-ladder.mjs';
// §HF-GRANT-MODEL · V4 · điểm 3+4 · seed / reset Permission cùng tx (D183·D184).
// D183 vế 2 (đổi vai ⇒ reset): điểm 4 xoá + seed lại NGUYÊN TỬ. Phương án A
// (MASTER phán sau ACK): wrap `$transaction` cả 2 điểm, `audit(...)` chạy
// NGOÀI tx (khớp khuôn điểm 1+2 accept invites).
import {
  seedPermissionsForMembership,
  resetPermissionsForRoleChange,
} from '@/lib/permissions/seed-writer';

export const runtime = 'nodejs';

// D464 (Block 2a): removed the isElevated cross-ws bypass — an elevated session
// manages members only in a workspace it holds a real LEADER+ membership in.
// (D458 · Block 2b: elevated passes shared helpers by real membership rank; no SYSTEM tier.)
async function resolveManagerRole(userId: number, workspaceId: number): Promise<{ ok: true; role: string } | { ok: false }> {
  const m = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId, workspaceId } } });
  if (!m || !hasAtLeast(m.role, 'LEADER')) return { ok: false };
  return { ok: true, role: m.role };
}

// C5 fix: any authenticated user was reading every workspace's roster via GET.
// Roster is tenant-private — visibility = SYSTEM, workspace manager, or member
// with the canViewTeam flag on their own membership row.
//
// K14z-γ-1b (D168b · 20/08): GET exempted from checkApiRoleForWorkspace('LEADER')
// migrate. STAFF + m.canViewTeam=true là opt-in per membership hợp lệ; prepend
// gate LEADER+ sẽ REGRESSION quyền C5. Verdict giữ `helper-under-labeled`,
// exemption `R-canViewTeam-STAFF-opt-in@2026-08-20` (K14_AUDIT_EXEMPTIONS.json).
// HF-2 (D465 · uniform with checkApiRoleForWorkspace): 'not-member' → 404, a member
// without roster rights → 403, else 'ok'.
async function assertCanViewMembers(userId: number, workspaceId: number): Promise<'ok' | 'not-member' | 'forbidden'> {
  // D464 (Block 2a): removed the isElevated cross-ws bypass — an elevated session
  // views a roster only where it holds a real membership (LEADER+ or canViewTeam).
  const m = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId, workspaceId } } });
  if (!m) return 'not-member';
  if (hasAtLeast(m.role, 'LEADER')) return 'ok';
  return m.canViewTeam ? 'ok' : 'forbidden';
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const workspaceId = Number(id);
  const view = await assertCanViewMembers(session.sub, workspaceId);
  if (view === 'not-member') return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  if (view === 'forbidden') return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const members = await prisma.membership.findMany({
    where: { workspaceId },
    include: { user: { select: { id: true, email: true, name: true, role: true, status: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const manager = await resolveManagerRole(session.sub, workspaceId);
  // K13 · V6 — expose vai người xem trong ws để client lọc <option> theo canInviteRole.
  return NextResponse.json({ ok: true, items: members, canManage: manager.ok, myRoleInWs: manager.ok ? manager.role : null });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const workspaceId = Number(id);
  // K14z-γ-1b · D168 · gate URL-scoped LEADER+, giữ resolveManagerRole cho role STRING (canInviteRole).
  const guard = await checkApiRoleForWorkspace(workspaceId, 'LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const manager = await resolveManagerRole(session.sub, workspaceId);
  if (!manager.ok) return NextResponse.json({ ok: false, error: 'workspace-owner-required' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const { email, role } = body || {};
  const targetRole = (role || 'STAFF') as string;
  // K13 · V1+V2 (D121a·D121b) — thang mời SUY TỪ VAI, 1 nguồn.
  if (!canInviteRole(manager.role, targetRole)) {
    return NextResponse.json({ ok: false, error: 'invite-ladder-denied', inviterRole: manager.role, targetRole }, { status: 403 });
  }
  if (!email) return NextResponse.json({ ok: false, error: 'email-required' }, { status: 400 });
  const user = await prisma.user.findUnique({ where: { email: String(email).toLowerCase().trim() } });
  if (!user) return NextResponse.json({ ok: false, error: 'user-not-found' }, { status: 404 });

  const existing = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: user.id, workspaceId } } });
  if (existing) return NextResponse.json({ ok: false, error: 'already-member' }, { status: 409 });

  // §HF-GRANT-MODEL · V4 · điểm 3 · wrap $transaction: membership.create + seed
  // Permission nguyên tử. Nửa chừng lỗi = rollback cả 2. Audit chạy NGOÀI tx
  // (phương án A · MASTER phán · khớp khuôn accept invites).
  const m = await prisma.$transaction(async (tx) => {
    const membership = await tx.membership.create({
      data: { userId: user.id, workspaceId, role: targetRole, invitedBy: session.sub },
    });
    // D182 · TIÊU THỤ (await) — kết quả seed rollback cùng membership khi lỗi.
    await seedPermissionsForMembership(tx, {
      workspaceId,
      userId: user.id,
      role: targetRole,
    });
    return membership;
  });
  await audit(session, { action: 'WORKSPACE.MEMBER_ADD', target: 'workspace', targetId: workspaceId, meta: { email, role: targetRole }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, membership: m });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const workspaceId = Number(id);
  // K14z-γ-1b · D168 · gate URL-scoped LEADER+ trước read body (fail-fast).
  const guard = await checkApiRoleForWorkspace(workspaceId, 'LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { userId } = await req.json().catch(() => ({}));
  if (!userId) return NextResponse.json({ ok: false, error: 'userId-required' }, { status: 400 });
  const manager = await resolveManagerRole(session.sub, workspaceId);
  if (!manager.ok) return NextResponse.json({ ok: false, error: 'workspace-owner-required' }, { status: 403 });
  if (userId === session.sub) return NextResponse.json({ ok: false, error: 'cannot-remove-self' }, { status: 400 });
  // go-live-3f X2c: FounderPowerGrant gate — member.remove is DANGER.
  // HF-2 (GLOSSARY §3 grant scope PER-WORKSPACE · D476): the power (and the elevated
  // short-circuit) is read in the URL workspace, not the caller's active one.
  const gate = await checkFounderPowerApiForWorkspace('member.remove', workspaceId);
  if (gate instanceof Response) return gate;

  await prisma.membership.delete({ where: { userId_workspaceId: { userId: Number(userId), workspaceId } } });
  await audit(session, { action: 'WORKSPACE.MEMBER_REMOVE', target: 'workspace', targetId: workspaceId, meta: { userId }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const workspaceId = Number(id);
  // K14z-γ-1b · D168 · gate URL-scoped LEADER+.
  const guard = await checkApiRoleForWorkspace(workspaceId, 'LEADER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { userId, canViewTeam, role, jobTitleId } = await req.json().catch(() => ({}));
  if (!userId) return NextResponse.json({ ok: false, error: 'userId-required' }, { status: 400 });
  const manager = await resolveManagerRole(session.sub, workspaceId);
  if (!manager.ok) return NextResponse.json({ ok: false, error: 'workspace-owner-required' }, { status: 403 });

  const data: { canViewTeam?: boolean; role?: string; jobTitleId?: number | null } = {};
  if (typeof canViewTeam === 'boolean') data.canViewTeam = canViewTeam;
  if (role && ['FOUNDER', 'LEADER', 'STAFF'].includes(role)) data.role = role;
  // K7a-v2 · V6 · D100b: gán chức vụ vào Membership.jobTitleId.
  // Chấp nhận null (bỏ chức vụ · D95: không bắt buộc) hoặc id thuộc kind='JOB_TITLE'.
  if (jobTitleId === null) {
    data.jobTitleId = null;
  } else if (jobTitleId != null) {
    const jt = Number(jobTitleId);
    if (!Number.isInteger(jt) || jt <= 0) return NextResponse.json({ ok: false, error: 'jobTitleId invalid' }, { status: 400 });
    const row = await prisma.taxonomy.findUnique({ where: { id: jt } });
    if (!row || row.kind !== 'JOB_TITLE') {
      return NextResponse.json({ ok: false, error: 'jobTitleId must reference kind=JOB_TITLE' }, { status: 400 });
    }
    data.jobTitleId = jt;
  }
  if (Object.keys(data).length === 0) return NextResponse.json({ ok: false, error: 'no-fields' }, { status: 400 });
  // K13 · V1+V2 (D121a·D121b·D121d) — đổi vai (kể cả promote lên FOUNDER) đi qua thang mời,
  // KHÔNG qua bảng công tắc `member.role.promote` (đã bỏ ở V3).
  if (data.role && !canInviteRole(manager.role, data.role)) {
    return NextResponse.json({ ok: false, error: 'invite-ladder-denied', inviterRole: manager.role, targetRole: data.role }, { status: 403 });
  }

  // §HF-GRANT-MODEL · V4 · điểm 4 · wrap $transaction: fetch `before` + update +
  // reset Permission KHI vai thực sự đổi (D183 vế 2 · DoD #5c). Chỉ reset khi
  // `before.role !== updated.role` — request PATCH { canViewTeam } không đụng
  // Permission; PATCH { role: X } mà bậc trùng cũng không đụng. Nguyên tử ·
  // audit chạy NGOÀI tx.
  const updated = await prisma.$transaction(async (tx) => {
    const before = await tx.membership.findUnique({
      where: { userId_workspaceId: { userId: Number(userId), workspaceId } },
      select: { role: true },
    });
    const m = await tx.membership.update({
      where: { userId_workspaceId: { userId: Number(userId), workspaceId } },
      data,
    });
    // DoD #5c · CHỈ reset khi vai thực sự đổi (không chỉ vì request có `role`).
    // Đột biến ⑤ (xoá điều kiện `before.role !== m.role`) ⇒ PATCH { canViewTeam }
    // hoặc PATCH { role: bậc-cũ } cũng xoá sạch quyền, guard cú pháp bắt.
    if (data.role && before && before.role !== m.role) {
      // D182 · TIÊU THỤ kết quả reset (await) — rollback cùng update khi lỗi.
      await resetPermissionsForRoleChange(tx, {
        workspaceId,
        userId: Number(userId),
        newRole: m.role,
      });
    }
    return m;
  });
  await audit(session, { action: 'WORKSPACE.MEMBER_UPDATE', target: 'workspace', targetId: workspaceId, meta: { userId, ...data }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, membership: updated });
}
