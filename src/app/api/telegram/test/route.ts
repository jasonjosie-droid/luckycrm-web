import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { sendTelegram } from '@/lib/telegram';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  await requireSession();
  const body = await req.json().catch(() => ({}));
  const { configId, botToken: rawToken, chatId: rawChat } = body || {};
  let botToken = rawToken as string | undefined;
  let chatId = rawChat as string | undefined;
  if (configId) {
    const cfg = await prisma.telegramConfig.findUnique({ where: { id: Number(configId) } });
    if (!cfg) return NextResponse.json({ ok: false, error: 'no-config' }, { status: 404 });
    botToken = cfg.botToken;
    chatId = cfg.chatId;
  }
  if (!botToken || !chatId) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  try {
    await sendTelegram(botToken, chatId, '✅ <b>Lucky CRM</b>\nTest message từ Telegram config — kết nối OK.');
    await prisma.telegramMessageLog.create({ data: { chatId, status: 'SENT' } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    await prisma.telegramMessageLog.create({ data: { chatId, status: 'FAILED', errorMessage: String((err as Error).message) } });
    return NextResponse.json({ ok: false, error: String((err as Error).message) }, { status: 400 });
  }
}
