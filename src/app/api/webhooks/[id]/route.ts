import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole, type Session } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { AVAILABLE_EVENTS, maskWebhookRow } from '@/lib/webhooks';

export const runtime = 'nodejs';

// audit-batch-2 B2.a: verify webhook thuộc caller's workspace.
async function findVisible(session: Session, id: number) {
  const ws = await scopeWorkspaceId(session);
  const where = ws === undefined ? { id } : { AND: [{ id }, { workspaceId: ws }] };
  return prisma.webhook.findFirst({ where });
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'FOUNDER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const wid = Number(id);
  const webhook = await findVisible(session, wid);
  if (!webhook) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const deliveries = await prisma.webhookDelivery.findMany({ where: { webhookId: webhook.id }, orderBy: { deliveredAt: 'desc' }, take: 30 });
  // H4 fix: mask secret in detail GET too (same reasoning as list).
  return NextResponse.json({ ok: true, webhook: maskWebhookRow(webhook), deliveries });
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'FOUNDER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const wid = Number(id);
  const existing = await findVisible(session, wid);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};
  if (body.name !== undefined) data.name = body.name;
  if (body.url !== undefined) { try { new URL(body.url); data.url = body.url; } catch { return NextResponse.json({ ok: false, error: 'invalid-url' }, { status: 400 }); } }
  if (body.active !== undefined) data.active = !!body.active;
  if (body.events !== undefined) data.events = JSON.stringify((body.events as string[]).filter((e) => (AVAILABLE_EVENTS as readonly string[]).includes(e)));
  const updated = await prisma.webhook.update({ where: { id: wid }, data });
  await audit(session, { action: 'WEBHOOK.UPDATE', target: 'webhook', targetId: id, meta: { changed: Object.keys(data) }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, webhook: maskWebhookRow(updated) });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'FOUNDER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const wid = Number(id);
  const existing = await findVisible(session, wid);
  if (!existing) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  await prisma.webhook.delete({ where: { id: wid } });
  await audit(session, { action: 'WEBHOOK.DELETE', target: 'webhook', targetId: id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true });
}
