import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { writeWorkspaceCookie } from '@/lib/workspace';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: 'unauthorized', hint: 'Đăng nhập rồi thử lại.' }, { status: 401 });
  const { code } = await params;

  const invite = await prisma.invite.findUnique({ where: { code }, include: { workspace: { select: { id: true, name: true, slug: true } } } });
  if (!invite) return NextResponse.json({ ok: false, error: 'invite-not-found' }, { status: 404 });
  if (invite.revokedAt) return NextResponse.json({ ok: false, error: 'invite-revoked' }, { status: 410 });
  if (invite.expiresAt < new Date()) return NextResponse.json({ ok: false, error: 'invite-expired' }, { status: 410 });
  if (invite.usedCount >= invite.maxUses) return NextResponse.json({ ok: false, error: 'invite-exhausted' }, { status: 410 });

  const user = await prisma.user.findUnique({ where: { id: session.sub }, select: { emailVerified: true, status: true } });
  if (!user || user.status !== 'ACTIVE') return NextResponse.json({ ok: false, error: 'inactive' }, { status: 403 });
  if (!user.emailVerified) return NextResponse.json({ ok: false, error: 'email-not-verified', hint: 'Xác thực email trước.' }, { status: 403 });

  const existing = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: session.sub, workspaceId: invite.workspaceId } } });
  if (existing) {
    await writeWorkspaceCookie(invite.workspaceId);
    return NextResponse.json({ ok: true, alreadyMember: true, workspace: invite.workspace });
  }

  const hasAnyMembership = await prisma.membership.count({ where: { userId: session.sub } });
  const isFirstMembership = hasAnyMembership === 0;

  await prisma.$transaction([
    prisma.membership.create({
      data: {
        userId: session.sub,
        workspaceId: invite.workspaceId,
        role: invite.invitedRole,
        canViewTeam: false,
        invitedBy: invite.invitedById,
        isDefault: isFirstMembership,
      },
    }),
    prisma.invite.update({ where: { code }, data: { usedCount: { increment: 1 } } }),
  ]);
  if (isFirstMembership) await writeWorkspaceCookie(invite.workspaceId);
  await audit(session, { action: 'INVITE.ACCEPT', target: 'workspace', targetId: invite.workspaceId, meta: { code, role: invite.invitedRole }, ip: ipFromRequest(req) });

  return NextResponse.json({ ok: true, workspace: invite.workspace, role: invite.invitedRole });
}
