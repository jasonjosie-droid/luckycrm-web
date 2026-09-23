import { prisma } from './db';
import { Encryptor } from './context-library/encryptor';

const ENV_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const ENV_CHAT = process.env.TELEGRAM_DEFAULT_CHAT_ID || '';

// H5 fix (2026-08-03): AES-256-GCM encrypt/decrypt for TelegramConfig.botToken.
// Writes: encryptTelegramBotToken() → botTokenEnc column. Reads (dispatch loop):
// readTelegramBotToken() → prefers botTokenEnc, falls back to legacy `botToken`
// plaintext during backfill rollout. Follow-up migration drops the plaintext.
export function encryptTelegramBotToken(plaintext: string): string {
  return Encryptor.encrypt('aes-256-gcm', plaintext);
}
export function readTelegramBotToken(row: { botTokenEnc?: string | null; botToken: string }): string {
  if (row.botTokenEnc) {
    try { return Encryptor.decrypt('aes-256-gcm', row.botTokenEnc); } catch { /* corrupt → fall back */ }
  }
  return row.botToken;
}

// IA/N0 (2026-08-12): PROJECT kind removed with the Project model. Alerts are
// scoped by workspaceId (DEFAULT). K-WHITEWASH Block 1 (D459): the SECURITY kind
// (the private owner-only access-probe channel) is removed with the tripwire.
// K3c-ACT-UI (2026-08-29 · D297·D301): ACTIVITY_DIGEST kind — daily digest
// per-workspace of ActivityEvent rollup, scheduled by TelegramConfig.scheduleTime.
export const ALLOWED_TELEGRAM_KINDS = ['DEFAULT', 'ACTIVITY_DIGEST'] as const;
export type TelegramKind = typeof ALLOWED_TELEGRAM_KINDS[number];
export function isTelegramKind(k: unknown): k is TelegramKind {
  return typeof k === 'string' && (ALLOWED_TELEGRAM_KINDS as readonly string[]).includes(k);
}

// H4 fix: strip botToken from TelegramConfig rows before serializing to any API
// response. Preview only (last 4 chars). A leaked bot token lets anyone send
// messages as the bot (impersonation of the security/business alert channel).
// Send loop reads the DB row directly with .botToken; only the API mask uses this.
// H5: also strips botTokenEnc so ciphertext never lands in an API response.
export function maskTelegramRow<T extends { botToken?: string | null; botTokenEnc?: string | null }>(
  row: T,
): Omit<T, 'botToken' | 'botTokenEnc'> & { botTokenPreview: string } {
  const token = row.botToken ?? '';
  const preview = token.length > 4 ? `…${token.slice(-4)}` : '••••';
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { botToken: _s, botTokenEnc: _e, ...rest } = row;
  return { ...rest, botTokenPreview: preview };
}

type AlertLike = {
  id?: number;
  type: string;
  severity: string;
  title: string;
  message?: string | null;
  relatedCid?: string | null;
};

export async function sendTelegram(botToken: string, chatId: string, text: string) {
  if (!botToken || !chatId) throw new Error('Missing botToken or chatId');
  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) {
    const error = json?.description || res.statusText;
    throw new Error(`Telegram ${res.status}: ${error}`);
  }
  return json;
}

// Resolve the workspace an alert belongs to via alert.relatedCid →
// GoogleAdsAccount.workspaceId. Returns null when there is no ws hint —
// SYSTEM configs (workspaceId=null) still fire; tenant configs never
// receive a cross-tenant broadcast this way. Same pattern as webhooks.ts.
// IA/N0 (2026-08-12): projectId branch removed with the Project model.
async function resolveAlertWorkspaceId(alert: AlertLike): Promise<number | null> {
  if (alert.relatedCid) {
    const acc = await prisma.googleAdsAccount.findFirst({
      where: { cid: alert.relatedCid }, select: { workspaceId: true },
    }).catch(() => null);
    if (acc) return acc.workspaceId;
  }
  return null;
}

export async function dispatchAlertTelegram(alert: AlertLike): Promise<void> {
  const targets: Array<{ botToken: string; chatId: string }> = [];

  if (ENV_TOKEN && ENV_CHAT) targets.push({ botToken: ENV_TOKEN, chatId: ENV_CHAT });

  const wsId = await resolveAlertWorkspaceId(alert);

  try {
    // SYSTEM (workspaceId=null) DEFAULT configs always fire (platform broadcast).
    // Tenant configs fire only when the alert resolves to their workspace.
    const orClauses: Array<Record<string, unknown>> = [
      { kind: 'DEFAULT', workspaceId: null },
    ];
    if (wsId != null) {
      orClauses.push({ kind: 'DEFAULT', workspaceId: wsId });
    }
    const configs = await prisma.telegramConfig.findMany({
      where: { enabled: true, OR: orClauses },
    });
    // H5: decrypt bot token via helper (prefers botTokenEnc, falls back to plaintext).
    for (const c of configs) targets.push({ botToken: readTelegramBotToken(c), chatId: c.chatId });
  } catch { /* DB unavailable, fall back to env */ }

  if (targets.length === 0) return;

  const text = formatAlert(alert);
  await Promise.allSettled(
    targets.map(async (t) => {
      try {
        await sendTelegram(t.botToken, t.chatId, text);
        await prisma.telegramMessageLog.create({
          data: { alertId: alert.id ?? null, chatId: t.chatId, status: 'SENT' },
        }).catch(() => {});
      } catch (err) {
        const msg = String((err as Error).message || err);
        await prisma.telegramMessageLog.create({
          data: { alertId: alert.id ?? null, chatId: t.chatId, status: 'FAILED', errorMessage: msg },
        }).catch(() => {});
      }
    }),
  );
}

// K3c-ACT-UI (2026-08-29 · D297·D301·D307 · PLAN §14.3): dispatch daily activity
// digest per workspace. Reads TelegramConfig kind='ACTIVITY_DIGEST' rows within
// scheduleTime window (±5 min) that have not lastSentAt today. Sends summary,
// updates lastSentAt. Called by cron 'activity-digest' job (job-registry.ts).
export async function dispatchActivityDigests(nowUtc: Date = new Date()): Promise<{
  scanned: number;
  sent: number;
  skippedAlreadySent: number;
  skippedOutOfWindow: number;
  failed: number;
}> {
  const stats = { scanned: 0, sent: 0, skippedAlreadySent: 0, skippedOutOfWindow: 0, failed: 0 };
  const configs = await prisma.telegramConfig.findMany({
    where: { enabled: true, kind: 'ACTIVITY_DIGEST' },
  }).catch(() => [] as Awaited<ReturnType<typeof prisma.telegramConfig.findMany>>);
  stats.scanned = configs.length;
  for (const c of configs) {
    if (c.workspaceId == null) continue; // ACTIVITY_DIGEST requires workspace scope
    if (!c.scheduleTime || !/^\d{2}:\d{2}$/.test(c.scheduleTime)) continue;
    const nowHcm = shiftToHcm(nowUtc);
    if (!withinScheduleWindow(nowHcm, c.scheduleTime, 5)) {
      stats.skippedOutOfWindow++;
      continue;
    }
    // Dedupe: same day already sent
    if (c.lastSentAt && sameHcmDay(c.lastSentAt, nowUtc)) {
      stats.skippedAlreadySent++;
      continue;
    }
    try {
      const digestText = await buildActivityDigestText(c.workspaceId, nowUtc);
      const token = readTelegramBotToken(c);
      await sendTelegram(token, c.chatId, digestText);
      await prisma.telegramConfig.update({
        where: { id: c.id },
        data: { lastSentAt: nowUtc },
      });
      await prisma.telegramMessageLog.create({
        data: { alertId: null, chatId: c.chatId, status: 'SENT' },
      }).catch(() => {});
      stats.sent++;
    } catch (err) {
      const msg = String((err as Error).message || err);
      await prisma.telegramMessageLog.create({
        data: { alertId: null, chatId: c.chatId, status: 'FAILED', errorMessage: `activity-digest: ${msg}` },
      }).catch(() => {});
      stats.failed++;
    }
  }
  return stats;
}

// UTC → Asia/Ho_Chi_Minh (UTC+7 fixed, no DST). Returns HCM wall-clock Date.
function shiftToHcm(utc: Date): Date {
  return new Date(utc.getTime() + 7 * 60 * 60 * 1000);
}

function sameHcmDay(a: Date, b: Date): boolean {
  const aHcm = shiftToHcm(a);
  const bHcm = shiftToHcm(b);
  return (
    aHcm.getUTCFullYear() === bHcm.getUTCFullYear() &&
    aHcm.getUTCMonth() === bHcm.getUTCMonth() &&
    aHcm.getUTCDate() === bHcm.getUTCDate()
  );
}

function withinScheduleWindow(nowHcm: Date, scheduleTime: string, toleranceMin: number): boolean {
  const [hh, mm] = scheduleTime.split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return false;
  const scheduledMin = hh * 60 + mm;
  const nowMin = nowHcm.getUTCHours() * 60 + nowHcm.getUTCMinutes();
  const diff = Math.abs(nowMin - scheduledMin);
  return diff <= toleranceMin;
}

async function buildActivityDigestText(workspaceId: number, nowUtc: Date): Promise<string> {
  // Digest = last 24h activity for this workspace.
  const since = new Date(nowUtc.getTime() - 24 * 60 * 60 * 1000);
  const events = await prisma.activityEvent.findMany({
    where: { workspaceId, serverTime: { gte: since } },
    orderBy: [{ serverTime: 'desc' }],
    take: 200,
    select: { type: true, actorUserId: true },
  });
  const total = events.length;
  const byType = new Map<string, number>();
  const byActor = new Map<number | 'system', number>();
  for (const e of events) {
    byType.set(e.type, (byType.get(e.type) ?? 0) + 1);
    const actorKey = e.actorUserId ?? 'system';
    byActor.set(actorKey, (byActor.get(actorKey) ?? 0) + 1);
  }
  const topTypes = Array.from(byType.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([t, n]) => `  · <code>${escapeHtml(t)}</code>: ${n}`)
    .join('\n');
  const lines = [
    `📊 <b>Nhật ký hoạt động — Digest 24h</b>`,
    `Workspace: <code>${workspaceId}</code>`,
    `Tổng sự kiện: <b>${total}</b>`,
    ``,
    `Top loại:`,
    topTypes || '  (không có sự kiện)',
    ``,
    `Xem chi tiết: /management`,
  ];
  return lines.join('\n');
}

function formatAlert(a: AlertLike) {
  const icon = a.severity === 'CRITICAL' ? '🚨' : a.severity === 'HIGH' ? '⚠️' : 'ℹ️';
  const lines = [
    `${icon} <b>${escapeHtml(a.title)}</b>`,
    `Type: <code>${escapeHtml(a.type)}</code>`,
    `Severity: ${escapeHtml(a.severity)}`,
  ];
  if (a.relatedCid) lines.push(`CID: <code>${escapeHtml(a.relatedCid)}</code>`);
  if (a.message) lines.push('', escapeHtml(a.message));
  return lines.join('\n');
}

function escapeHtml(s: string) {
  return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] || c));
}
