import { prisma } from '@/lib/db';
import { requireSystem } from '@/lib/auth';
import WebhooksClient from './WebhooksClient';

export const dynamic = 'force-dynamic';

export default async function WebhooksPage() {
  await requireSystem('/webhooks');
  const [webhooks, recentDeliveries] = await Promise.all([
    prisma.webhook.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.webhookDelivery.findMany({ orderBy: { deliveredAt: 'desc' }, take: 30, include: { webhook: { select: { name: true } } } }),
  ]);
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Webhooks</h1>
      <p className="muted text-sm mb-6">Outgoing HTTP hook khi event xảy ra trong Lucky CRM (alert / sync / notification). Payload có HMAC-SHA256 signature ở header <code>X-Lucky-Signature</code>. Retry 3 lần exponential backoff 1s→5s→30s, timeout 10s.</p>
      <WebhooksClient initial={webhooks} recentDeliveries={recentDeliveries} />
    </div>
  );
}
