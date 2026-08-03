import { prisma } from '@/lib/db';
import { requireSession, canBypassWorkspace } from '@/lib/auth';
import { visibleProjectsFilter } from '@/lib/access';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { maskTelegramRow } from '@/lib/telegram';
import TelegramClient from './TelegramClient';

export const dynamic = 'force-dynamic';

// audit-batch-2 B2.b: TelegramConfig now has direct workspaceId column.
// SYSTEM sees all + workspaceId=null (global DEFAULT/SECURITY).
// Non-SYSTEM sees own workspace configs only.
export default async function TelegramPage() {
  const session = await requireSession();
  const projFilter = await visibleProjectsFilter(session);
  const visibleProjects = canBypassWorkspace(session)
    ? await prisma.project.findMany({ select: { id: true, name: true, code: true } })
    : await prisma.project.findMany({ where: projFilter, select: { id: true, name: true, code: true } });
  let configsWhere: { workspaceId?: number } = {};
  if (!canBypassWorkspace(session)) {
    const ws = await scopeWorkspaceId(session);
    // Non-SYSTEM without active-ws → no configs shown. With ws → filter direct column.
    configsWhere = ws === undefined || ws === -1 ? { workspaceId: -1 } : { workspaceId: ws };
  }
  // H4 fix: never ship raw botToken into a Client Component prop (would land in
  // the browser HTML/RSC payload). Mask before passing.
  const configs = (await prisma.telegramConfig.findMany({ where: configsWhere, orderBy: { createdAt: 'asc' } })).map(maskTelegramRow);
  const envConfigured = Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_DEFAULT_CHAT_ID);
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Telegram</h1>
      <p className="muted text-sm mb-6">Cấu hình bot + chat ID. Mỗi alert sẽ gửi tới mọi config DEFAULT đang enabled và config PROJECT khớp project của tài khoản.</p>
      <TelegramClient initial={configs} projects={visibleProjects} envConfigured={envConfigured} />
    </div>
  );
}
