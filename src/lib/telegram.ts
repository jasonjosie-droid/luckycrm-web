import { prisma } from './db';

const ENV_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const ENV_CHAT = process.env.TELEGRAM_DEFAULT_CHAT_ID || '';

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

export async function dispatchAlertTelegram(alert: AlertLike, projectId?: number | null): Promise<void> {
  const targets: Array<{ botToken: string; chatId: string }> = [];

  if (ENV_TOKEN && ENV_CHAT) targets.push({ botToken: ENV_TOKEN, chatId: ENV_CHAT });

  try {
    const configs = await prisma.telegramConfig.findMany({
      where: {
        enabled: true,
        OR: [
          { kind: 'DEFAULT' },
          ...(projectId ? [{ kind: 'PROJECT', projectId }] : []),
        ],
      },
    });
    for (const c of configs) targets.push({ botToken: c.botToken, chatId: c.chatId });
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
