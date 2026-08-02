import { prisma } from '@/lib/db';
import { requireSession, canBypassWorkspace } from '@/lib/auth';
import { visibleProjectsFilter } from '@/lib/access';
import TelegramClient from './TelegramClient';

export const dynamic = 'force-dynamic';

export default async function TelegramPage() {
  const session = await requireSession();
  // P2.C: TelegramConfig chưa có workspaceId (defer P2.d/e). Scope via projectId matching
  // visible projects (config có projectId hoặc null=DEFAULT global → MASTERMIND only).
  // Non-MASTERMIND: config phải khớp projectId thuộc workspace mình.
  const projFilter = await visibleProjectsFilter(session);
  const visibleProjects = canBypassWorkspace(session)
    ? await prisma.project.findMany({ select: { id: true, name: true, code: true } })
    : await prisma.project.findMany({ where: projFilter, select: { id: true, name: true, code: true } });
  const visibleProjectIds = visibleProjects.map((p) => p.id);
  const configsWhere = canBypassWorkspace(session)
    ? {}
    : { projectId: { in: visibleProjectIds } };
  const configs = await prisma.telegramConfig.findMany({ where: configsWhere, orderBy: { createdAt: 'asc' } });
  const envConfigured = Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_DEFAULT_CHAT_ID);
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Telegram</h1>
      <p className="muted text-sm mb-6">Cấu hình bot + chat ID. Mỗi alert sẽ gửi tới mọi config DEFAULT đang enabled và config PROJECT khớp project của tài khoản.</p>
      <TelegramClient initial={configs} projects={visibleProjects} envConfigured={envConfigured} />
    </div>
  );
}
