import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast } from '@/lib/auth';
import { checkFounderPowerApi } from '@/lib/founder-powers-server';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

async function assertCanManageWorkspace(userId: number, workspaceId: number, isSystem: boolean | undefined): Promise<boolean> {
  if (isSystem) return true;
  const m = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId, workspaceId } } });
  return !!m && hasAtLeast(m.role, 'LEADER');
}

// C5 fix: any authenticated user was reading every workspace's roster via GET.
// Roster is tenant-private — visibility = SYSTEM, workspace manager, or member
// with the canViewTeam flag on their own membership row.
async function assertCanViewMembers(userId: number, workspaceId: number, isSystem: boolean | undefined): Promise<boolean> {
  if (isSystem) return true;
  const m = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId, workspaceId } } });
  if (!m) return false;
  if (hasAtLeast(m.role, 'LEADER')) return true;
  return Boolean(m.canViewTeam);
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const workspaceId = Number(id);
  if (!(await assertCanViewMembers(session.sub, workspaceId, session.isSystem))) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  const members = await prisma.membership.findMany({
    where: { workspaceId },
    include: { user: { select: { id: true, email: true, name: true, role: true, status: true } } },
    orderBy: { createdAt: 'asc' },
  });
  return NextResponse.json({ ok: true, items: members, canManage: await assertCanManageWorkspace(session.sub, workspaceId, session.isSystem) });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const workspaceId = Number(id);
  if (!(await assertCanManageWorkspace(session.sub, workspaceId, session.isSystem))) return NextResponse.json({ ok: false, error: 'workspace-owner-required' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const { email, role } = body || {};
  // go-live-3f X2c: FounderPowerGrant gate. FOUNDER-role add = SYSTEM only.
  const targetRole = (role || 'STAFF') as string;
  if (!session.isSystem) {
    if (targetRole === 'FOUNDER') {
      return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
    }
    const powerKey = targetRole === 'LEADER' ? 'member.invite.leader' as const : 'member.invite.staff' as const;
    const gate = await checkFounderPowerApi(powerKey);
    if (gate instanceof Response) return gate;
  }
  if (!email) return NextResponse.json({ ok: false, error: 'email-required' }, { status: 400 });
  const user = await prisma.user.findUnique({ where: { email: String(email).toLowerCase().trim() } });
  if (!user) return NextResponse.json({ ok: false, error: 'user-not-found' }, { status: 404 });

  const existing = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: user.id, workspaceId } } });
  if (existing) return NextResponse.json({ ok: false, error: 'already-member' }, { status: 409 });

  const m = await prisma.membership.create({
    data: { userId: user.id, workspaceId, role: role || 'STAFF', invitedBy: session.sub },
  });
  await audit(session, { action: 'WORKSPACE.MEMBER_ADD', target: 'workspace', targetId: workspaceId, meta: { email, role: role || 'STAFF' }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, membership: m });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const workspaceId = Number(id);
  const { userId } = await req.json().catch(() => ({}));
  if (!userId) return NextResponse.json({ ok: false, error: 'userId-required' }, { status: 400 });
  if (!(await assertCanManageWorkspace(session.sub, workspaceId, session.isSystem))) return NextResponse.json({ ok: false, error: 'workspace-owner-required' }, { status: 403 });
  if (userId === session.sub) return NextResponse.json({ ok: false, error: 'cannot-remove-self' }, { status: 400 });
  // go-live-3f X2c: FounderPowerGrant gate — member.remove is DANGER.
  if (!session.isSystem) {
    const gate = await checkFounderPowerApi('member.remove');
    if (gate instanceof Response) return gate;
  }

  await prisma.membership.delete({ where: { userId_workspaceId: { userId: Number(userId), workspaceId } } });
  await audit(session, { action: 'WORKSPACE.MEMBER_REMOVE', target: 'workspace', targetId: workspaceId, meta: { userId }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const workspaceId = Number(id);
  const { userId, canViewTeam, role, jobTitleId } = await req.json().catch(() => ({}));
  if (!userId) return NextResponse.json({ ok: false, error: 'userId-required' }, { status: 400 });
  if (!(await assertCanManageWorkspace(session.sub, workspaceId, session.isSystem))) return NextResponse.json({ ok: false, error: 'workspace-owner-required' }, { status: 403 });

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
  // go-live-3f X2c: promoting to FOUNDER tier requires member.role.promote power
  // (or SYSTEM). Demote/canViewTeam toggle stays free for canManage callers.
  if (!session.isSystem && data.role === 'FOUNDER') {
    const gate = await checkFounderPowerApi('member.role.promote');
    if (gate instanceof Response) return gate;
  }

  const updated = await prisma.membership.update({
    where: { userId_workspaceId: { userId: Number(userId), workspaceId } },
    data,
  });
  await audit(session, { action: 'WORKSPACE.MEMBER_UPDATE', target: 'workspace', targetId: workspaceId, meta: { userId, ...data }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, membership: updated });
}
