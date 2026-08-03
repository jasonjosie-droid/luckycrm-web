import { createHmac, randomBytes } from 'crypto';
import { prisma } from './db';
import { log } from './logger';
import { subscribe, type BusEvent } from './event-bus';

const MAX_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [1000, 5000, 30_000];
const TIMEOUT_MS = 10_000;

export const AVAILABLE_EVENTS = ['alert-created', 'sync-received', 'notification', 'cycle-progress'] as const;
export type WebhookEvent = typeof AVAILABLE_EVENTS[number];

export function generateSecret(): string {
  return 'whsec_' + randomBytes(24).toString('base64url');
}

export function sign(secret: string, timestamp: number, body: string): string {
  const payload = `${timestamp}.${body}`;
  return 't=' + timestamp + ',v1=' + createHmac('sha256', secret).update(payload).digest('hex');
}

// audit-batch-2 B2.a: per-tenant dispatch. Only fire webhooks whose workspaceId
// matches the event's origin. For CID-tagged events resolve workspaceId via
// GoogleAdsAccount lookup. For notification events (userId scoped) fire only
// webhooks in workspaces the user is member of. Events without workspace hint
// fire to ALL webhooks (broadcast preserved for legacy behavior).
async function resolveEventWorkspaceIds(event: BusEvent): Promise<number[] | null> {
  if (event.type === 'sync-received' || event.type === 'alert-created') {
    if (!event.cid) return null; // system-wide → broadcast (SYSTEM webhooks catch)
    const acc = await prisma.googleAdsAccount.findFirst({
      where: { cid: event.cid }, select: { workspaceId: true },
    }).catch(() => null);
    return acc ? [acc.workspaceId] : [];
  }
  if (event.type === 'cycle-progress') {
    if (!event.currentCid) return null;
    const acc = await prisma.googleAdsAccount.findFirst({
      where: { cid: event.currentCid }, select: { workspaceId: true },
    }).catch(() => null);
    return acc ? [acc.workspaceId] : [];
  }
  if (event.type === 'notification') {
    const memberships = await prisma.membership.findMany({
      where: { userId: event.userId }, select: { workspaceId: true },
    }).catch(() => []);
    return memberships.map((m) => m.workspaceId);
  }
  return null;
}

export async function dispatchWebhookEvent(event: BusEvent) {
  if (!('type' in event) || !AVAILABLE_EVENTS.includes(event.type as WebhookEvent)) return;
  const wsIds = await resolveEventWorkspaceIds(event);
  const where = wsIds === null
    ? { active: true } // broadcast (no ws context)
    : wsIds.length === 0
      ? { id: -1 } // resolvable event but no matching ws → drop
      : { active: true, workspaceId: { in: wsIds } };
  const webhooks = await prisma.webhook.findMany({ where }).catch(() => []);
  if (webhooks.length === 0) return;
  const targets = webhooks.filter((w) => {
    try { return (JSON.parse(w.events) as string[]).includes(event.type); } catch { return false; }
  });
  if (targets.length === 0) return;

  await Promise.allSettled(targets.map((w) => deliverOnce(w.id, event.type, event)));
}

async function deliverOnce(webhookId: number, eventType: string, payload: unknown): Promise<void> {
  const webhook = await prisma.webhook.findUnique({ where: { id: webhookId } });
  if (!webhook || !webhook.active) return;

  const body = JSON.stringify({ event: eventType, data: payload, timestamp: Date.now() });
  let lastStatus = 0;
  let lastError: string | null = null;
  let lastBody = '';
  let attempts = 0;

  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    attempts = i + 1;
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = sign(webhook.secret, timestamp, body);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(webhook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Lucky-CRM-Webhook/1.0',
          'X-Lucky-Event': eventType,
          'X-Lucky-Signature': signature,
          'X-Lucky-Timestamp': String(timestamp),
        },
        body,
        signal: controller.signal,
      });
      clearTimeout(timer);
      lastStatus = res.status;
      lastBody = (await res.text().catch(() => '')).slice(0, 500);
      if (res.ok) {
        await prisma.webhookDelivery.create({ data: { webhookId, event: eventType, payload: body.slice(0, 4000), status: 'OK', httpStatus: res.status, attempts, responseBody: lastBody } });
        await prisma.webhook.update({ where: { id: webhookId }, data: { lastDeliveryAt: new Date(), lastStatus: 'OK', totalSent: { increment: 1 } } });
        return;
      }
      lastError = `HTTP ${res.status}`;
    } catch (err) {
      clearTimeout(timer);
      lastError = String((err as Error).message).slice(0, 200);
    }
    if (i < MAX_ATTEMPTS - 1) await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[i]));
  }

  await prisma.webhookDelivery.create({ data: { webhookId, event: eventType, payload: body.slice(0, 4000), status: 'FAILED', httpStatus: lastStatus || null, attempts, errorMessage: lastError, responseBody: lastBody || null } });
  await prisma.webhook.update({ where: { id: webhookId }, data: { lastDeliveryAt: new Date(), lastStatus: 'FAILED', totalFailed: { increment: 1 } } });
  log.warn(`webhook ${webhookId} failed after ${attempts} attempts:`, lastError);
}

export async function deliverTestWebhook(webhookId: number): Promise<{ ok: boolean; error?: string; status?: number }> {
  const webhook = await prisma.webhook.findUnique({ where: { id: webhookId } });
  if (!webhook) return { ok: false, error: 'not-found' };
  const body = JSON.stringify({ event: 'test', data: { message: 'Test webhook delivery from Lucky CRM', at: new Date().toISOString() }, timestamp: Date.now() });
  const timestamp = Math.floor(Date.now() / 1000);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetch(webhook.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Lucky-CRM-Webhook/1.0',
        'X-Lucky-Event': 'test',
        'X-Lucky-Signature': sign(webhook.secret, timestamp, body),
        'X-Lucky-Timestamp': String(timestamp),
      },
      body,
      signal: controller.signal,
    });
    clearTimeout(timer);
    const respBody = (await res.text().catch(() => '')).slice(0, 500);
    await prisma.webhookDelivery.create({ data: { webhookId, event: 'test', payload: body.slice(0, 4000), status: res.ok ? 'OK' : 'FAILED', httpStatus: res.status, attempts: 1, responseBody: respBody } });
    return { ok: res.ok, status: res.status, error: res.ok ? undefined : `HTTP ${res.status}` };
  } catch (err) {
    const msg = String((err as Error).message).slice(0, 200);
    await prisma.webhookDelivery.create({ data: { webhookId, event: 'test', payload: body.slice(0, 4000), status: 'FAILED', attempts: 1, errorMessage: msg } });
    return { ok: false, error: msg };
  }
}

let subscribed = false;
export function startWebhookListener() {
  if (subscribed) return;
  subscribed = true;
  subscribe((ev) => { dispatchWebhookEvent(ev).catch(() => {}); });
  log.info('webhook listener attached to event bus');
}
