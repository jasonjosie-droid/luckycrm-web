import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { sendTelegram, readTelegramBotToken } from '@/lib/telegram';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

// audit-batch-2 B2.b: direct workspaceId check (lifted from project relation).
export async function POST(req: Request) {
  const session = await requireSession();
  const body = await req.json().catch(() => ({}));
  const { configId, botToken: rawToken, chatId: rawChat } = body || {};
  let botToken = rawToken as string | undefined;
  let chatId = rawChat as string | undefined;
  if (configId) {
    const cfg = await prisma.telegramConfig.findUnique({ where: { id: Number(configId) } });
    if (!cfg) return NextResponse.json({ ok: false, error: 'no-config' }, { status: 404 });
    if (cfg.workspaceId == null) {
      // GLOBAL config: unchanged elevated-only (fate pending a Jason ruling · HF-1 HOLD).
      if (!session.isElevated) return NextResponse.json({ ok: false, error: 'no-config' }, { status: 404 });
    } else {
      // D464 (HF-1): a workspace config is testable only from its OWN workspace — for
      // EVERY session, elevated included. Cross-tenant stays an opaque 404 (D465).
      const ws = await scopeWorkspaceId(session);
      if (ws === -1 || cfg.workspaceId !== ws) {
        return NextResponse.json({ ok: false, error: 'no-config' }, { status: 404 });
      }
    }
    // H5: decrypt via helper (falls back to plaintext for legacy rows).
    botToken = readTelegramBotToken(cfg);
    chatId = cfg.chatId;
  }
  if (!botToken || !chatId) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  try {
    await sendTelegram(botToken, chatId, '✅ <b>Lucky CRM</b>\nTest message từ Telegram config — kết nối OK.');
    await prisma.telegramMessageLog.create({ data: { chatId, status: 'SENT' } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    await prisma.telegramMessageLog.create({ data: { chatId, status: 'FAILED', errorMessage: String((err as Error).message).slice(0, 200) } });
    return NextResponse.json({ ok: false, error: 'send-failed' }, { status: 400 });
  }
}
