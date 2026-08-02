import { prisma } from '@/lib/db';
import { requireMastermind } from '@/lib/auth';
import DevicesClient from './DevicesClient';

export const dynamic = 'force-dynamic';

export default async function DevicesPage() {
  // System-identity only (stealth 404). ExtensionDevice/SyncLog/DeviceCommand have
  // no workspaceId → cross-tenant, so restricted to the system identity.
  await requireMastermind('/devices');

  const devices = await prisma.extensionDevice.findMany({
    orderBy: { lastSeenAt: 'desc' },
  });
  // ExtensionDevice không có relation SyncLog trong schema — dùng groupBy để đếm.
  const syncCounts = await prisma.syncLog.groupBy({
    by: ['deviceId'],
    _count: { _all: true },
  });
  const countByDevice = new Map<string, number>();
  for (const c of syncCounts) {
    if (c.deviceId) countByDevice.set(c.deviceId, c._count._all);
  }

  const recentCommands = await prisma.deviceCommand.findMany({
    orderBy: { issuedAt: 'desc' }, take: 50,
  });

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Extension devices</h1>
      <p className="muted text-sm mb-6">
        Remote command channel — CRM push lệnh <code>sync-now</code>, <code>refresh-cid</code>, <code>open-cid</code>, <code>cycle-all</code>, <code>ping</code>, <code>restart</code> tới extension qua SSE.
        Không thay HTTP polling hoàn toàn — extension vẫn có alarm sync 5–15 phút, nhưng push commands realtime khi cần.
      </p>
      <DevicesClient
        devices={devices.map((d) => ({
          ...d,
          lastSeenAt: d.lastSeenAt?.toISOString() || null,
          firstSeenAt: d.registeredAt?.toISOString() || null,
          syncCount: countByDevice.get(d.deviceId) || 0,
        }))}
        recentCommands={recentCommands.map((c) => ({
          ...c,
          issuedAt: c.issuedAt.toISOString(),
          deliveredAt: c.deliveredAt?.toISOString() || null,
          ackedAt: c.ackedAt?.toISOString() || null,
          expiresAt: c.expiresAt.toISOString(),
        }))}
      />
    </div>
  );
}
