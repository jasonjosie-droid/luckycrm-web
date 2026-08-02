import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { visibleAccountsFilter, visibleCidList } from '@/lib/access';

export const runtime = 'nodejs';

// AU2 · Cross-currency aggregate fix (2026-08-02).
// P2.b · Workspace-scoped aggregation (2026-08-02) — no more cross-tenant leak.
function num(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === 'number') return v;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

export async function GET() {
  const session = await requireSession();
  const accFilter = await visibleAccountsFilter(session);
  const cids = await visibleCidList(session);
  // P2.b.3 (2026-08-02): alerts relatedCid=null = system-wide = MASTERMIND-only.
  const alertCidFilter = cids ? { relatedCid: { in: cids } } : {};
  const [accounts, campaigns, alerts] = await Promise.all([
    prisma.googleAdsAccount.findMany({
      where: accFilter,
      select: {
        id: true, computedStatus: true, currency: true,
        totalSpendAmount: true, balanceAmount: true,
        spendTotalUsd: true, balanceAmountUsd: true, netCostUsd: true,
      },
    }),
    prisma.campaign.findMany({ where: { account: accFilter }, select: { clicks: true, impressions: true, ctr: true, avgCpc: true, cost: true } }),
    prisma.alert.count({ where: { AND: [{ status: 'OPEN' }, alertCidFilter] } }),
  ]);

  const totals = campaigns.reduce(
    (acc, c) => ({
      clicks: acc.clicks + (c.clicks || 0),
      impressions: acc.impressions + (c.impressions || 0),
      cost: acc.cost + (c.cost || 0),
    }),
    { clicks: 0, impressions: 0, cost: 0 },
  );
  const avgCtr = totals.impressions ? (totals.clicks / totals.impressions) * 100 : 0;
  const avgCpc = totals.clicks ? totals.cost / totals.clicks : 0;

  // Native totalActualCost — kept for backward compat (mixes currency, misleading).
  // Consumers should prefer totalActualCostUsd + totalActualCostByCurrency.
  const totalActualCost = accounts.reduce((s, a) => s + num(a.totalSpendAmount), 0);

  // USD grand total — only accounts that have spendTotalUsd (Wise succeeded at sync).
  let totalActualCostUsd = 0;
  let usdCoverageWith = 0;
  for (const a of accounts) {
    if (a.spendTotalUsd != null) {
      totalActualCostUsd += num(a.spendTotalUsd);
      usdCoverageWith++;
    }
  }

  // Per-currency breakdown — sum native by currency bucket (accurate per bucket).
  const totalActualCostByCurrency: Record<string, number> = {};
  for (const a of accounts) {
    const cur = a.currency || 'UNKNOWN';
    totalActualCostByCurrency[cur] = (totalActualCostByCurrency[cur] || 0) + num(a.totalSpendAmount);
  }

  const statuses = accounts.reduce<Record<string, number>>((m, a) => {
    const k = a.computedStatus || 'NO_DATA';
    m[k] = (m[k] || 0) + 1;
    return m;
  }, {});

  return NextResponse.json({
    ok: true,
    accountsCount: accounts.length,
    campaignsCount: campaigns.length,
    totals: {
      clicks: totals.clicks,
      impressions: totals.impressions,
      cost: totals.cost,
      ctr: avgCtr,
      cpc: avgCpc,
      // AU2 (2026-08-02): Native total kept as-is; USD normalized total added.
      totalActualCost,                    // ⚠ mixes currency — display only per-currency
      totalActualCostUsd,                 // USD normalized (Wise-frozen at sync time)
      totalActualCostByCurrency,          // { KRW: n, USD: n, VND: n, ... }
      usdCoverage: { total: accounts.length, withUsd: usdCoverageWith },
    },
    statuses,
    alertsOpen: alerts,
  });
}
