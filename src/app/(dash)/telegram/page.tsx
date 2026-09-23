import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import { maskTelegramRow } from '@/lib/telegram';
import TelegramClient from './TelegramClient';

export const dynamic = 'force-dynamic';

// audit-batch-2 B2.b: TelegramConfig now has direct workspaceId column.
// D464 (Block 2a): EVERY session — incl. elevated — sees only its OWN workspace
// configs (no cross-tenant all-configs view). Without an active ws → none shown.
// IA/N0 (2026-08-12): PROJECT kind + project picker removed with the Project model.
export default async function TelegramPage() {
  const session = await requireSession();
  const ws = await scopeWorkspaceId(session);
  const configsWhere: { workspaceId?: number } =
    ws === undefined || ws === -1 ? { workspaceId: -1 } : { workspaceId: ws };
  // H4 fix: never ship raw botToken into a Client Component prop (would land in
  // the browser HTML/RSC payload). Mask before passing.
  const configs = (await prisma.telegramConfig.findMany({ where: configsWhere, orderBy: { createdAt: 'asc' } })).map(maskTelegramRow);
  const envConfigured = Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_DEFAULT_CHAT_ID);
  return (
    <div>
      <h1 className="text-2xl font-strong mb-1">Telegram</h1>
      <p className="muted text-sm mb-6">Cấu hình bot + chat ID. Mỗi alert sẽ gửi tới mọi config DEFAULT đang enabled cho workspace tương ứng.</p>
      <TelegramClient initial={configs} envConfigured={envConfigured} />
    </div>
  );
}
