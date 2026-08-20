import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { deliverTestWebhook } from '@/lib/webhooks';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('FOUNDER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id } = await params;
  const wid = Number(id);
  // audit-batch-2 B2.a: verify webhook thuộc caller's workspace.
  const ws = await scopeWorkspaceId(session);
  if (ws !== undefined) {
    const w = await prisma.webhook.findFirst({ where: { AND: [{ id: wid }, { workspaceId: ws }] }, select: { id: true } });
    if (!w) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  const result = await deliverTestWebhook(wid);
  await audit(session, { action: 'WEBHOOK.TEST', target: 'webhook', targetId: id, meta: result, ip: ipFromRequest(req) });
  return NextResponse.json(result);
}
