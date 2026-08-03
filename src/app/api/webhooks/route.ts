import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { generateSecret, AVAILABLE_EVENTS } from '@/lib/webhooks';

export const runtime = 'nodejs';

// audit-batch-2 B2.a: Webhook per-tenant. Revert F-14 interim SYSTEM-only.
// ADMIN (LEADER+) of a workspace manages own tenant's webhooks.

export async function GET() {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const ws = await scopeWorkspaceId(session);
  const items = await prisma.webhook.findMany({
    where: ws === undefined ? {} : { workspaceId: ws },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json({ ok: true, items });
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!await hasWsRole(session, 'ADMIN')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const { name, url, events } = body || {};
  if (!name || !url) return NextResponse.json({ ok: false, error: 'name-and-url-required' }, { status: 400 });
  try { new URL(url); } catch { return NextResponse.json({ ok: false, error: 'invalid-url' }, { status: 400 }); }
  const evList: string[] = Array.isArray(events) && events.length > 0 ? events.filter((e: string) => (AVAILABLE_EVENTS as readonly string[]).includes(e)) : ['alert-created'];
  const secret = generateSecret();
  const workspaceId = await writeWorkspaceId(session);
  const created = await prisma.webhook.create({
    data: { workspaceId, name, url, secret, events: JSON.stringify(evList), createdBy: session.sub },
  });
  await audit(session, { action: 'WEBHOOK.CREATE', target: 'webhook', targetId: created.id, meta: { name, url, events: evList }, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, webhook: created, message: 'Secret hiển thị ngay dưới — dùng để verify HMAC signature ở endpoint của bạn.' });
}
