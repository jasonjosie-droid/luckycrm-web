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
    if (!session.isSystem) {
      if (cfg.workspaceId == null) return NextResponse.json({ ok: false, error: 'no-config' }, { status: 404 });
      const ws = await scopeWorkspaceId(session);
      if (ws === undefined || ws === -1 || cfg.workspaceId !== ws) {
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
