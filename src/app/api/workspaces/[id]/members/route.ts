import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

async function assertCanManageWorkspace(userId: number, workspaceId: number, isMastermind: boolean | undefined): Promise<boolean> {
  if (isMastermind) return true;
  const m = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId, workspaceId } } });
  return m?.role === 'FOUNDER' || m?.role === 'LEADER' || m?.role === 'OWNER' || m?.role === 'ADMIN';
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const workspaceId = Number(id);
  const members = await prisma.membership.findMany({
    where: { workspaceId },
    include: { user: { select: { id: true, email: true, name: true, role: true, status: true } } },
    orderBy: { createdAt: 'asc' },
  });
  return NextResponse.json({ ok: true, items: members, canManage: await assertCanManageWorkspace(session.sub, workspaceId, session.isMastermind) });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const workspaceId = Number(id);
  if (!(await assertCanManageWorkspace(session.sub, workspaceId, session.isMastermind))) return NextResponse.json({ ok: false, error: 'workspace-owner-required' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const { email, role } = body || {};
  if (!email) return NextResponse.json({ ok: false, error: 'email-required' }, { status: 400 });
  const user = await prisma.user.findUnique({ where: { email: String(email).toLowerCase().trim() } });
  if (!user) return NextResponse.json({ ok: false, error: 'user-not-found' }, { status: 404 });

  const existing = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: user.id, workspaceId } } });
  if (existing) return NextResponse.json({ ok: false, error: 'already-member' }, { status: 409 });

  const m = await prisma.membership.create({
    data: { userId: user.id, workspaceId, role: role || 'MEMBER', invitedBy: session.sub },
  });
  await audit(session, { action: 'WORKSPACE.MEMBER_ADD', target: 'workspace', targetId: workspaceId, meta: { email, role: role || 'MEMBER' }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, membership: m });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const workspaceId = Number(id);
  const { userId } = await req.json().catch(() => ({}));
  if (!userId) return NextResponse.json({ ok: false, error: 'userId-required' }, { status: 400 });
  if (!(await assertCanManageWorkspace(session.sub, workspaceId, session.isMastermind))) return NextResponse.json({ ok: false, error: 'workspace-owner-required' }, { status: 403 });
  if (userId === session.sub) return NextResponse.json({ ok: false, error: 'cannot-remove-self' }, { status: 400 });

  await prisma.membership.delete({ where: { userId_workspaceId: { userId: Number(userId), workspaceId } } });
  await audit(session, { action: 'WORKSPACE.MEMBER_REMOVE', target: 'workspace', targetId: workspaceId, meta: { userId }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const workspaceId = Number(id);
  const { userId, canViewTeam, role } = await req.json().catch(() => ({}));
  if (!userId) return NextResponse.json({ ok: false, error: 'userId-required' }, { status: 400 });
  if (!(await assertCanManageWorkspace(session.sub, workspaceId, session.isMastermind))) return NextResponse.json({ ok: false, error: 'workspace-owner-required' }, { status: 403 });

  const data: { canViewTeam?: boolean; role?: string } = {};
  if (typeof canViewTeam === 'boolean') data.canViewTeam = canViewTeam;
  if (role && ['FOUNDER', 'LEADER', 'MEMBER'].includes(role)) data.role = role;
  if (Object.keys(data).length === 0) return NextResponse.json({ ok: false, error: 'no-fields' }, { status: 400 });

  const updated = await prisma.membership.update({
    where: { userId_workspaceId: { userId: Number(userId), workspaceId } },
    data,
  });
  await audit(session, { action: 'WORKSPACE.MEMBER_UPDATE', target: 'workspace', targetId: workspaceId, meta: { userId, ...data }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, membership: updated });
}
