import { prisma } from '@/lib/db';
import AlertsClient from './AlertsClient';
import { requireSession, canWrite , hasWsRole } from '@/lib/auth';
import { visibleCidList } from '@/lib/access';

export const dynamic = 'force-dynamic';

export default async function AlertsPage() {
  const session = await requireSession();
  const cids = await visibleCidList(session);
  // P-B.4: scope to the caller's visible CIDs. cids=null → system identity (all alerts,
  // incl. null-cid). A tenant no longer sees null-cid (system-wide) alerts — consistent
  // with the dashboard/widget policy (P2.b.3) where relatedCid=null is system-only.
  const alerts = await prisma.alert.findMany({
    where: cids ? { relatedCid: { in: cids } } : {},
    orderBy: [{ status: 'asc' }, { firstSeenAt: 'desc' }],
  });
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Alerts</h1>
      <p className="muted text-sm mb-6">Cảnh báo từ Alert engine. {await hasWsRole(session, 'MEMBER') ? 'Bấm Ack / Resolve / Ignore để xử lý.' : 'Read-only.'}</p>
      <AlertsClient initial={alerts} canWrite={await hasWsRole(session, 'MEMBER')} />
    </div>
  );
}
