import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { visibleProjectsFilter } from '@/lib/access';
import { sendTelegram } from '@/lib/telegram';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const session = await requireSession();
  const body = await req.json().catch(() => ({}));
  const { configId, botToken: rawToken, chatId: rawChat } = body || {};
  let botToken = rawToken as string | undefined;
  let chatId = rawChat as string | undefined;
  if (configId) {
    const cfg = await prisma.telegramConfig.findUnique({ where: { id: Number(configId) } });
    if (!cfg) return NextResponse.json({ ok: false, error: 'no-config' }, { status: 404 });
    // audit-wave-2 F-25: verify config thuộc caller's workspace via project relation.
    // SYSTEM bypass. Non-SYSTEM: config phải có projectId trong visible projects.
    if (!session.isSystem) {
      if (cfg.projectId == null) {
        // Global DEFAULT config = SYSTEM only.
        return NextResponse.json({ ok: false, error: 'no-config' }, { status: 404 });
      }
      const projFilter = await visibleProjectsFilter(session);
      const proj = await prisma.project.findFirst({
        where: { AND: [{ id: cfg.projectId }, projFilter] },
        select: { id: true },
      });
      if (!proj) return NextResponse.json({ ok: false, error: 'no-config' }, { status: 404 });
    }
    botToken = cfg.botToken;
    chatId = cfg.chatId;
  }
  if (!botToken || !chatId) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });
  try {
    await sendTelegram(botToken, chatId, '✅ <b>Lucky CRM</b>\nTest message từ Telegram config — kết nối OK.');
    await prisma.telegramMessageLog.create({ data: { chatId, status: 'SENT' } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    // F-25: don't echo token in error string (may leak bot secret).
    await prisma.telegramMessageLog.create({ data: { chatId, status: 'FAILED', errorMessage: String((err as Error).message).slice(0, 200) } });
    return NextResponse.json({ ok: false, error: 'send-failed' }, { status: 400 });
  }
}
