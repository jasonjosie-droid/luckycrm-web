import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { generateSecret, AVAILABLE_EVENTS, maskWebhookRow, encryptWebhookSecret } from '@/lib/webhooks';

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
  // H4 fix: never return the raw signing secret on list. Preview only.
  return NextResponse.json({ ok: true, items: items.map(maskWebhookRow) });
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
  // H5: new rows always get secretEnc. Plaintext `secret` also stored during
  // rollout for backward compat with any read path not yet updated; a future
  // migration drops it once the backfill script has processed legacy rows.
  const created = await prisma.webhook.create({
    data: {
      workspaceId, name, url,
      secret,
      secretEnc: encryptWebhookSecret(secret),
      events: JSON.stringify(evList),
      createdBy: session.sub,
    },
  });
  await audit(session, { action: 'WEBHOOK.CREATE', target: 'webhook', targetId: created.id, meta: { name, url, events: evList }, ip: ipFromRequest(req) });
  // H4 + H5: never ship the ciphertext blob back over the wire. Show the raw
  // secret ONCE here (one-time reveal — user has to copy it), then only preview
  // on subsequent GET.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { secretEnc: _drop, ...reveal } = created;
  return NextResponse.json({ ok: true, webhook: reveal, message: 'Secret hiển thị ngay dưới — dùng để verify HMAC signature ở endpoint của bạn.' });
}
