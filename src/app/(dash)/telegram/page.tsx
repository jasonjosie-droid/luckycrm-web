import { prisma } from '@/lib/db';
import TelegramClient from './TelegramClient';

export const dynamic = 'force-dynamic';

export default async function TelegramPage() {
  const [configs, projects] = await Promise.all([
    prisma.telegramConfig.findMany({ orderBy: { createdAt: 'asc' } }),
    prisma.project.findMany({ select: { id: true, name: true, code: true } }),
  ]);
  const envConfigured = Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_DEFAULT_CHAT_ID);
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Telegram</h1>
      <p className="muted text-sm mb-6">Cấu hình bot + chat ID. Mỗi alert sẽ gửi tới mọi config DEFAULT đang enabled và config PROJECT khớp project của tài khoản.</p>
      <TelegramClient initial={configs} projects={projects} envConfigured={envConfigured} />
    </div>
  );
}
