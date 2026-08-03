import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { visibleAccountsFilter, visibleCidList } from '@/lib/access';
import { serialize } from '@/lib/prisma-serialized';
import AnomaliesClient from './AnomaliesClient';
import { fmtNumber, relTime } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function AnomaliesPage() {
  const session = await requireSession();
  // P2.b hotfix (2026-08-02): scope by workspace. AnomalyBaseline has no account
  // relation → first resolve visible account IDs, then filter baselines by them.
  const [cids, accFilter] = await Promise.all([visibleCidList(session), visibleAccountsFilter(session)]);
  const cidFilter = cids ? { cid: { in: cids } } : {};
  const visibleAccounts = await prisma.googleAdsAccount.findMany({ where: accFilter, select: { id: true } });
  const visibleAccountIds = visibleAccounts.map((a) => a.id);

  const [recent, baselines] = await Promise.all([
    prisma.anomalyDetection.findMany({
      where: cidFilter,
      orderBy: { detectedAt: 'desc' }, take: 60,
    }),
    prisma.anomalyBaseline.findMany({
      where: { accountId: { in: visibleAccountIds } },
      orderBy: { computedAt: 'desc' }, take: 200,
    }),
  ]);

  const accountIds = [...new Set(baselines.map((b) => b.accountId))];
  const accounts = await prisma.googleAdsAccount.findMany({ where: { id: { in: accountIds } }, select: { id: true, cid: true, accountName: true } });
  const byId = new Map(accounts.map((a) => [a.id, a]));

  const baselineByAccount = new Map<number, typeof baselines>();
  for (const b of baselines) {
    if (!baselineByAccount.has(b.accountId)) baselineByAccount.set(b.accountId, []);
    baselineByAccount.get(b.accountId)!.push(b);
  }

  const baselineGroups = [...baselineByAccount.entries()].map(([accountId, list]) => ({
    account: byId.get(accountId) || { id: accountId, cid: '?', accountName: null },
    baselines: list,
  }));

  return (
    <div>
      <div className="flex items-start justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold">Anomaly detection</h1>
          <p className="muted text-sm mt-1">
            Stats-based alert vượt rule-based: mỗi ngày compute mean/stddev metric 14 ngày qua từng CID,
            phát hiện today {'>'}±2σ. Chạy tự động qua Docker cron hoặc trigger tay bên dưới.
          </p>
        </div>
        <div className="text-sm muted">
          <div><strong className="ink">{fmtNumber(recent.length)}</strong> detection gần đây</div>
          <div><strong className="ink">{fmtNumber(baselines.length)}</strong> baseline · {baselineGroups.length} account</div>
        </div>
      </div>

      <AnomaliesClient
        recent={serialize(recent.map((r) => ({ ...r, detectedAt: r.detectedAt.toISOString() })))}
        baselineGroups={serialize(baselineGroups.map((g) => ({
          account: g.account,
          baselines: g.baselines.map((b) => ({ ...b, computedAt: b.computedAt.toISOString() })),
        })))}
      />
    </div>
  );
}
