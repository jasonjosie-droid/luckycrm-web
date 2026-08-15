import { prisma } from './db';
import { sendTelegram, readTelegramBotToken } from './telegram';
import { audit } from './audit';
import type { Session } from './auth';

// ── Access alert ────────────────────────────────────────────────────────────
// Records enumeration/probe attempts (guessing a CID outside your scope, or hitting
// a system-only route) to the audit log, and fires a Telegram alert to a PRIVATE
// security channel — never the shared business-alert channel, so the monitoring is
// not exposed to the team.
//
// Telegram target = TelegramConfig rows with kind 'SECURITY' (+ optional env
// TELEGRAM_SECURITY_CHAT_ID). If none configured, the probe is still fully recorded
// to the audit log — only the Telegram side is skipped.

export type ProbeKind = 'CID_PROBE' | 'RESTRICTED_ROUTE';

const THROTTLE_MS = 5 * 60 * 1000; // one Telegram per user+kind per 5 min (audit is never throttled)
const ENV_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const ENV_SECURITY_CHAT = process.env.TELEGRAM_SECURITY_CHAT_ID || '';

// Process-wide throttle map (pinned to globalThis so a duplicated module bundle in
// Next prod shares one instance — same pattern as ws-context's ALS).
const g = globalThis as unknown as { __accessAlertSentAt?: Map<string, number> };
const sentAt: Map<string, number> = g.__accessAlertSentAt ?? (g.__accessAlertSentAt = new Map());

export async function dispatchSecurityAlert(text: string): Promise<void> {
  const targets: Array<{ botToken: string; chatId: string }> = [];
  if (ENV_TOKEN && ENV_SECURITY_CHAT) targets.push({ botToken: ENV_TOKEN, chatId: ENV_SECURITY_CHAT });
  try {
    // SECURITY is a SYSTEM-only channel (workspaceId IS NULL per schema comment on
    // TelegramConfig). This filter is the enforcement point: any tenant-owned row
    // with kind='SECURITY' (should be rejected on write by the route, but defense
    // in depth here) does not receive probe alerts. Prevents a tenant FOUNDER from
    // self-provisioning into the platform-wide access-probe telemetry.
    const configs = await prisma.telegramConfig.findMany({ where: { enabled: true, kind: 'SECURITY', workspaceId: null } });
    // H5: decrypt via helper.
    for (const c of configs) targets.push({ botToken: readTelegramBotToken(c), chatId: c.chatId });
  } catch {
    /* DB unavailable → env target only */
  }
  if (targets.length === 0) return; // no private channel configured → audit-only
  await Promise.allSettled(targets.map((t) => sendTelegram(t.botToken, t.chatId, text).catch(() => {})));
}

function isThrottled(key: string): boolean {
  const now = Date.now();
  const last = sentAt.get(key) ?? 0;
  if (now - last < THROTTLE_MS) return true;
  sentAt.set(key, now);
  return false;
}

export async function recordProbe(
  session: Session,
  opts: { kind: ProbeKind; target: string; meta?: Record<string, unknown>; ip?: string | null },
): Promise<void> {
  // 1. Full forensic trail — every probe, never throttled.
  await audit(session, {
    action: `ACCESS.${opts.kind}`,
    target: opts.kind === 'CID_PROBE' ? 'account' : 'route',
    targetId: opts.target,
    meta: opts.meta,
    ip: opts.ip ?? null,
  });

  // 2. Telegram alert — throttled per user+kind so rapid enumeration can't flood.
  if (isThrottled(`${session.sub}:${opts.kind}`)) return;
  const label = opts.kind === 'CID_PROBE' ? 'CID enumeration' : 'Restricted route probe';
  const text = [
    `🚨 <b>Access alert — ${label}</b>`,
    `User: ${escapeHtml(session.email)} (id ${session.sub})`,
    `Target: <code>${escapeHtml(opts.target)}</code>`,
  ].join('\n');
  await dispatchSecurityAlert(text).catch(() => {});
}

// Analytics Hub Phase C · FIX-F1 · role-escalation attempt (STAFF hits a
// LEADER+ route like /strategy-matrix). Distinct from RESTRICTED_ROUTE because
// the route IS visible to the user (they can see it in nav via other means,
// screenshots, deep-links) — the failure mode is role-not-role-of-route, not
// route-does-not-exist. Records `role.escalation.attempt` in audit (per
// DATA_CONTRACT §11) + fires the same PRIVATE Telegram SECURITY channel with
// its own throttle bucket. Never throws — caller decides how to render 403.
export async function recordRoleEscalation(
  session: Session,
  opts: { target: string; requiredRole: string; actualRole: string; ip?: string | null },
): Promise<void> {
  await audit(session, {
    action: 'role.escalation.attempt',
    target: 'route',
    targetId: opts.target,
    meta: { required: opts.requiredRole, actual: opts.actualRole },
    ip: opts.ip ?? null,
  });

  if (isThrottled(`${session.sub}:ROLE_ESC`)) return;
  const text = [
    `🚨 <b>Access alert — Role escalation attempt</b>`,
    `User: ${escapeHtml(session.email)} (id ${session.sub})`,
    `Target: <code>${escapeHtml(opts.target)}</code>`,
    `Role: <code>${escapeHtml(opts.actualRole)}</code> → need <code>${escapeHtml(opts.requiredRole)}</code>`,
  ].join('\n');
  await dispatchSecurityAlert(text).catch(() => {});
}

function escapeHtml(s: string) {
  return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] || c));
}
