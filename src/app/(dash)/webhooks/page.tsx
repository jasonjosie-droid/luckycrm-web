import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { scopeWorkspaceId } from '@/lib/ws-scope';
import WebhooksClient from './WebhooksClient';

export const dynamic = 'force-dynamic';

// audit-batch-2 B2.a: Webhook per-tenant. FOUNDER of each ws manages own webhooks.
export default async function WebhooksPage() {
  const session = await requireRole('FOUNDER');
  const ws = await scopeWorkspaceId(session);
  const webhookWhere = ws === undefined ? {} : { workspaceId: ws };
  const [webhooks, recentDeliveries] = await Promise.all([
    prisma.webhook.findMany({ where: webhookWhere, orderBy: { createdAt: 'desc' } }),
    prisma.webhookDelivery.findMany({
      where: ws === undefined ? {} : { webhook: { workspaceId: ws } },
      orderBy: { deliveredAt: 'desc' }, take: 30,
      include: { webhook: { select: { name: true } } },
    }),
  ]);
  return (
    <div>
      <h1 className="text-2xl font-strong mb-1">Webhooks</h1>
      <p className="muted text-sm mb-6 max-w-[65ch]">Gửi HTTP hook tới hệ thống ngoài khi có sự kiện trong Lucky CRM.</p>
      <WebhooksClient initial={webhooks} recentDeliveries={recentDeliveries} />
    </div>
  );
}
