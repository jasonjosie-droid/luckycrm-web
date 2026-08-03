import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSystem } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';
import { AVAILABLE_EVENTS } from '@/lib/webhooks';

export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireSystem('/api/webhooks/[id]');
  const { id } = await params;
  const webhook = await prisma.webhook.findUnique({ where: { id: Number(id) } });
  if (!webhook) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const deliveries = await prisma.webhookDelivery.findMany({ where: { webhookId: webhook.id }, orderBy: { deliveredAt: 'desc' }, take: 30 });
  return NextResponse.json({ ok: true, webhook, deliveries });
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSystem('/api/webhooks/[id]');
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  if (body.name !== undefined) data.name = body.name;
  if (body.url !== undefined) { try { new URL(body.url); data.url = body.url; } catch { return NextResponse.json({ ok: false, error: 'invalid-url' }, { status: 400 }); } }
  if (body.active !== undefined) data.active = !!body.active;
  if (body.events !== undefined) data.events = JSON.stringify((body.events as string[]).filter((e) => (AVAILABLE_EVENTS as readonly string[]).includes(e)));
  const updated = await prisma.webhook.update({ where: { id: Number(id) }, data });
  await audit(session, { action: 'WEBHOOK.UPDATE', target: 'webhook', targetId: id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, webhook: updated });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSystem('/api/webhooks/[id]');
  const { id } = await params;
  await prisma.webhook.delete({ where: { id: Number(id) } });
  await audit(session, { action: 'WEBHOOK.DELETE', target: 'webhook', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
