import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  await requireSession();
  const [accounts, campaigns, alerts] = await Promise.all([
    prisma.googleAdsAccount.findMany({ select: { id: true, computedStatus: true, totalSpendAmount: true, balanceAmount: true, currency: true } }),
    prisma.campaign.findMany({ select: { clicks: true, impressions: true, ctr: true, avgCpc: true, cost: true } }),
    prisma.alert.count({ where: { status: 'OPEN' } }),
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
  const totalActualCost = accounts.reduce((s, a) => s + (a.totalSpendAmount || 0), 0);

  const statuses = accounts.reduce<Record<string, number>>((m, a) => {
    const k = a.computedStatus || 'NO_DATA';
    m[k] = (m[k] || 0) + 1;
    return m;
  }, {});

  return NextResponse.json({
    ok: true,
    accountsCount: accounts.length,
    campaignsCount: campaigns.length,
    totals: { clicks: totals.clicks, impressions: totals.impressions, cost: totals.cost, ctr: avgCtr, cpc: avgCpc, totalActualCost },
    statuses,
    alertsOpen: alerts,
  });
}
