import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { checkFounderPowerApi } from '@/lib/founder-powers-server';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireRole('FOUNDER');
  const { id } = await params;
  const keyId = Number(id);
  // audit-batch-1 F-A2: verify key thuộc caller's workspace (IDOR fix).
  const ws = await scopeWorkspaceId(session);
  if (ws !== undefined) {
    const key = await prisma.apiKey.findFirst({ where: { AND: [{ id: keyId }, { workspaceId: ws }] }, select: { id: true } });
    if (!key) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  // audit-batch-1 F-A3: apikey.manage power gate for non-SYSTEM.
  if (!session.isSystem) {
    const gate = await checkFounderPowerApi('apikey.manage');
    if (gate instanceof Response) return gate;
  }
  await prisma.apiKey.update({ where: { id: keyId }, data: { status: 'REVOKED' } });
  await audit(session, { action: 'API_KEY.REVOKE', target: 'api-key', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
