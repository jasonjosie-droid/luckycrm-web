import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { checkFounderPowerApi } from '@/lib/founder-powers-server';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const tokenId = Number(id);
  const token = await prisma.lppToken.findUnique({ where: { id: tokenId } });
  if (!token) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  // Owner of token can revoke self-token unconditionally. SYSTEM bypass.
  const isOwner = token.userId === session.sub;
  if (!isOwner && !session.isSystem) {
    // audit-batch-1 F-A4: cross-user revoke requires FOUNDER/LEADER role AND
    // lpp_token.rotate_others FounderPower (was: role only).
    const m = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: session.sub, workspaceId: token.workspaceId } } });
    const hasRole = m?.role === 'FOUNDER' || m?.role === 'LEADER' || m?.role === 'OWNER' || m?.role === 'ADMIN';
    if (!hasRole) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
    const gate = await checkFounderPowerApi('lpp_token.rotate_others');
    if (gate instanceof Response) return gate;
  }

  await prisma.lppToken.update({ where: { id: tokenId }, data: { revokedAt: new Date() } });
  await audit(session, { action: 'LPP_TOKEN.REVOKE', target: 'workspace', targetId: token.workspaceId, meta: { tokenId, tokenPrefix: token.tokenPrefix }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
