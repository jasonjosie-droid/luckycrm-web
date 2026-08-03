import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { checkFounderPowerApi } from '@/lib/founder-powers-server';
import { audit, ipFromRequest } from '@/lib/audit';
import { generateInviteCode, INVITE_DEFAULT_TTL_DAYS, INVITE_MAX_TTL_DAYS, isValidInviteRole } from '@/lib/invite';

export const runtime = 'nodejs';

async function canManage(userId: number, workspaceId: number, isSystem: boolean | undefined) {
  if (isSystem) return true;
  const m = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId, workspaceId } } });
  return m?.role === 'FOUNDER' || m?.role === 'LEADER' || m?.role === 'OWNER' || m?.role === 'ADMIN';
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const workspaceId = Number(id);
  if (!(await canManage(session.sub, workspaceId, session.isSystem))) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  const items = await prisma.invite.findMany({
    where: { workspaceId },
    orderBy: { createdAt: 'desc' },
    include: { invitedBy: { select: { id: true, name: true, email: true } } },
  });
  return NextResponse.json({ ok: true, items });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const workspaceId = Number(id);
  if (!(await canManage(session.sub, workspaceId, session.isSystem))) {
    return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const invitedRole = isValidInviteRole(body.invitedRole) ? body.invitedRole : 'MEMBER';
  // go-live-3f X2c: FounderPowerGrant gate. FOUNDER-role invite = SYSTEM only
  // (không có power cho phép Founder tự mời FOUNDER tier). Non-SYSTEM caller
  // needs member.invite.leader | member.invite.member power for the target role.
  if (!session.isSystem) {
    if (invitedRole === 'FOUNDER' || invitedRole === 'OWNER') {
      return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
    }
    const powerKey = invitedRole === 'LEADER' ? 'member.invite.leader' as const : 'member.invite.member' as const;
    const gate = await checkFounderPowerApi(powerKey);
    if (gate instanceof Response) return gate;
  }
  const maxUses = Math.max(1, Math.min(100, Number(body.maxUses) || 1));
  const ttlDays = Math.max(1, Math.min(INVITE_MAX_TTL_DAYS, Number(body.ttlDays) || INVITE_DEFAULT_TTL_DAYS));
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
  const code = generateInviteCode(24);
  const invite = await prisma.invite.create({
    data: { code, workspaceId, invitedRole, invitedById: session.sub, maxUses, expiresAt },
  });
  await audit(session, { action: 'INVITE.CREATE', target: 'workspace', targetId: workspaceId, meta: { code, invitedRole, maxUses, ttlDays }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, invite }, { status: 201 });
}
