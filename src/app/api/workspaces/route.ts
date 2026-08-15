import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, canBypassWorkspace } from '@/lib/auth';
import { listMemberships, writeWorkspaceCookie } from '@/lib/workspace';
import { audit, ipFromRequest } from '@/lib/audit';
import { FEATURE_KEYS } from '@/lib/features';

export const runtime = 'nodejs';

function slugify(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'workspace';
}

export async function GET() {
  const session = await requireSession();
  const memberships = await listMemberships(session.sub);
  const all = canBypassWorkspace(session)
    ? await prisma.workspace.findMany({ orderBy: { createdAt: 'asc' }, include: { _count: { select: { memberships: true } } } })
    : [];
  return NextResponse.json({ ok: true, memberships, all });
}

export async function POST(req: Request) {
  const session = await requireSession();
  // Only users with FOUNDER (or legacy OWNER) membership in ANY workspace, or SYSTEM, can create workspaces.
  if (!session.isSystem) {
    const founderMembership = await prisma.membership.findFirst({
      where: { userId: session.sub, role: { in: ['FOUNDER', 'OWNER'] } },
      select: { id: true },
    });
    if (!founderMembership) {
      return NextResponse.json({ ok: false, error: 'not-authorized-to-create-workspace', hint: 'Chỉ FOUNDER (hoặc SYSTEM) tạo được workspace mới.' }, { status: 403 });
    }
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
    return created;
  });
  if (isFirstWorkspace) await writeWorkspaceCookie(ws.id);
  await audit(session, { action: 'WORKSPACE.CREATE', target: 'workspace', targetId: ws.id, meta: { name, slug, firstWorkspace: isFirstWorkspace }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, workspace: ws });
}
