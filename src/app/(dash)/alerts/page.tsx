import { prisma } from '@/lib/db';
import AlertsClient from './AlertsClient';
import { requireSession, canWrite } from '@/lib/auth';
import { visibleCidList } from '@/lib/access';

export const dynamic = 'force-dynamic';

export default async function AlertsPage() {
  const session = await requireSession();
  const cids = await visibleCidList(session);
  const alerts = await prisma.alert.findMany({
    where: cids ? { OR: [{ relatedCid: { in: cids } }, { relatedCid: null }] } : {},
    orderBy: [{ status: 'asc' }, { firstSeenAt: 'desc' }],
  });
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Alerts</h1>
      <p className="muted text-sm mb-6">Cảnh báo từ Alert engine. {canWrite(session.role) ? 'Bấm Ack / Resolve / Ignore để xử lý.' : 'Read-only.'}</p>
      <AlertsClient initial={alerts} canWrite={canWrite(session.role)} />
    </div>
  );
}
