import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const tokenId = Number(id);
  const token = await prisma.lppToken.findUnique({ where: { id: tokenId } });
  if (!token) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  // Owner of token can revoke. Workspace FOUNDER/LEADER can revoke any member's token in their workspace. MASTERMIND bypass.
  const isOwner = token.userId === session.sub;
  let canRevoke = isOwner || session.isMastermind;
  if (!canRevoke) {
    const m = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: session.sub, workspaceId: token.workspaceId } } });
    canRevoke = m?.role === 'FOUNDER' || m?.role === 'LEADER' || m?.role === 'OWNER' || m?.role === 'ADMIN';
  }
  if (!canRevoke) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });

  await prisma.lppToken.update({ where: { id: tokenId }, data: { revokedAt: new Date() } });
  await audit(session, { action: 'LPP_TOKEN.REVOKE', target: 'workspace', targetId: token.workspaceId, meta: { tokenId, tokenPrefix: token.tokenPrefix }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
