import { NextResponse } from 'next/server';
import { requireSystem } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { deliverTestWebhook } from '@/lib/webhooks';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSystem('/api/webhooks/[id]/test');
  const { id } = await params;
  const result = await deliverTestWebhook(Number(id));
  await audit(session, { action: 'WEBHOOK.TEST', target: 'webhook', targetId: id, meta: result, ip: ipFromRequest(req) });
  return NextResponse.json(result);
}
