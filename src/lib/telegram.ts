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

export const ALLOWED_TELEGRAM_KINDS = ['DEFAULT', 'PROJECT', 'SECURITY'] as const;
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

// Resolve the workspace an alert belongs to via (projectId → Project.workspaceId)
// or (alert.relatedCid → GoogleAdsAccount.workspaceId). Returns null when there is
// no ws hint — SYSTEM configs (workspaceId=null) still fire; tenant configs never
// receive a cross-tenant broadcast this way. Same pattern as webhooks.ts.
async function resolveAlertWorkspaceId(alert: AlertLike, projectId: number | null): Promise<number | null> {
  if (projectId != null) {
    const proj = await prisma.project.findUnique({
      where: { id: projectId }, select: { workspaceId: true },
    }).catch(() => null);
    if (proj) return proj.workspaceId;
  }
  if (alert.relatedCid) {
    const acc = await prisma.googleAdsAccount.findFirst({
      where: { cid: alert.relatedCid }, select: { workspaceId: true },
    }).catch(() => null);
    if (acc) return acc.workspaceId;
  }
  return null;
}

export async function dispatchAlertTelegram(alert: AlertLike, projectId?: number | null): Promise<void> {
  const targets: Array<{ botToken: string; chatId: string }> = [];

  if (ENV_TOKEN && ENV_CHAT) targets.push({ botToken: ENV_TOKEN, chatId: ENV_CHAT });

  const wsId = await resolveAlertWorkspaceId(alert, projectId ?? null);

  try {
    // SYSTEM (workspaceId=null) DEFAULT configs always fire (platform broadcast).
    // Tenant configs fire only when the alert resolves to their workspace.
    // PROJECT configs additionally require the alert's projectId to match.
    const orClauses: Array<Record<string, unknown>> = [
      { kind: 'DEFAULT', workspaceId: null },
    ];
    if (wsId != null) {
      orClauses.push({ kind: 'DEFAULT', workspaceId: wsId });
      if (projectId != null) orClauses.push({ kind: 'PROJECT', projectId, workspaceId: wsId });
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
