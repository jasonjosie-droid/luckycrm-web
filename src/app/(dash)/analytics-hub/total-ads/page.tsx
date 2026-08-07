// Analytics Hub · Total Ads tab (RSC · Phase B).
// Header from payload.sub.w2. List body per-CID spend/CPC/impressions/CTR.

import { requireSession } from '@/lib/auth';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
// Timeframe v2 · Phase C — `parsed.tf` là TimeframeInput; dùng thẳng.
import { resolveTimeframe } from '@/lib/dashboard/timeframe';
import { redirect } from 'next/navigation';
import { visibleAccountsFilter } from '@/lib/access';
import { prisma } from '@/lib/db';
import { parseDeepLink } from '@/lib/analytics/deep-link-schema';
import { resolveSort } from '@/lib/analytics/whitelist-sort';
import { pickPrevBaseline } from '@/lib/analytics/period-diff';
import { fmtUsd } from '../_components/format';
import PaginationControl from '../_components/PaginationControl';
import TrackPageView from '../_components/TrackPageView';

export const dynamic = 'force-dynamic';

type PgProps = { searchParams: Promise<Record<string, string | string[] | undefined>>; };

export default async function TotalAdsPage({ searchParams }: PgProps) {
  const session = await requireSession();
  const spRaw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spRaw)) if (typeof v === 'string') sp.set(k, v);
  const parsed = parseDeepLink('total-ads', sp);
  const tf = parsed.tf; // TimeframeInput (preset | custom)

  let payload;
  try { payload = await fetchDashboardData(session, tf, 'AGGREGATE_DOMAIN'); }
  catch (e) { if (e instanceof MembershipInactiveError) redirect('/limbo'); throw e; }

  const filter = await visibleAccountsFilter(session);
  const range = resolveTimeframe(tf);
  // HOTFIX · use pre-built Date; `range.from` is a full ISO timestamp, not YYYY-MM-DD.
  const fromDate = range.fromDate;
  if (Number.isNaN(fromDate.getTime())) {
    throw new Error(`[total-ads] Invalid timeframe range: from=${range.from}`);
  }
  const { col, order } = resolveSort('total-ads', parsed.sort, parsed.order);

  const where = { AND: [filter, parsed.cid ? { cid: parsed.cid } : {}] };
  const [rowsBase, totalRows] = await Promise.all([
    prisma.googleAdsAccount.findMany({
      where,
      select: {
        id: true, cid: true, currency: true,
        spendTotalUsd: true, campaignsAvgCpc: true, campaignsImpressions: true, campaignsCtr: true,
        minSpendBudget: true,
      },
      orderBy: col === 'cid' ? { cid: order } : col === 'avgCpc' ? { campaignsAvgCpc: order } : col === 'impressions' ? { campaignsImpressions: order } : col === 'ctr' ? { campaignsCtr: order } : { spendTotalUsd: order },
      take: parsed.pageSize,
      skip: (parsed.page - 1) * parsed.pageSize,
    }),
    prisma.googleAdsAccount.count({ where }),
  ]);

  const accIds = rowsBase.map((r) => r.id);
  const prevSnaps = accIds.length
    ? await prisma.billingSnapshot.findMany({
        where: { accountId: { in: accIds }, capturedAt: { lte: fromDate } },
        select: { accountId: true, capturedAt: true, totalSpendAmountUsd: true },
      })
    : [];
  const prevByAcc = new Map<number, { capturedAt: Date; totalSpendAmountUsd: number | null }[]>();
  for (const s of prevSnaps) {
    const list = prevByAcc.get(s.accountId) ?? [];
    list.push({ capturedAt: s.capturedAt, totalSpendAmountUsd: s.totalSpendAmountUsd == null ? null : Number(s.totalSpendAmountUsd) });
    prevByAcc.set(s.accountId, list);
  }

  const rows = rowsBase.map((r) => {
    const curr = r.spendTotalUsd == null ? 0 : Number(r.spendTotalUsd);
    const prev = pickPrevBaseline(prevByAcc.get(r.id) ?? [], fromDate) ?? 0;
    const periodAdsUsd = Math.max(0, curr - prev);
    return { ...r, periodAdsUsd, currUsd: curr };
  });

  const w2 = payload.sub.w2;

  return (
    <div className="space-y-4">
      <TrackPageView action="analytics-hub.total-ads.view" />

      <section className="rounded-xl border border-dash-border bg-dash-panel p-5">
        <div className="text-xs text-dash-muted uppercase tracking-wide">Total Ads · Hero (USD, aggregate)</div>
        <div className="mt-2 text-3xl font-semibold tabular-nums text-dash-ink-strong">{fmtUsd(w2.totalAdsUsd)}</div>
        <div className="mt-1 text-sm text-dash-muted">Active CID {w2.activeCid} · Δ vs kỳ trước {w2.delta30dPct == null ? '—' : `${w2.delta30dPct.toFixed(2)}%`}</div>
      </section>

      <section className="rounded-xl border border-dash-border bg-dash-panel p-4 overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-dash-border text-dash-muted text-xs uppercase tracking-wide">
              <th className="text-left px-2 py-2">CID</th>
              <th className="text-right px-2 py-2">Period Ads (USD)</th>
              <th className="text-right px-2 py-2">Lifetime Ads (USD)</th>
              <th className="text-right px-2 py-2">Avg CPC</th>
              <th className="text-right px-2 py-2">Impressions</th>
              <th className="text-right px-2 py-2">CTR</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-dash-border last:border-0">
                <td className="text-left px-2 py-1.5 tabular-nums">{r.cid}</td>
                <td className="text-right px-2 py-1.5 tabular-nums font-semibold">{fmtUsd(r.periodAdsUsd)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums text-dash-muted">{fmtUsd(r.currUsd)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">
                  {r.campaignsAvgCpc == null ? '—' : Number(r.campaignsAvgCpc).toFixed(2)}
                </td>
                <td className="text-right px-2 py-1.5 tabular-nums">{r.campaignsImpressions?.toLocaleString() ?? '—'}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">
                  {r.campaignsCtr == null ? '—' : `${(Number(r.campaignsCtr) * 100).toFixed(2)}%`}
                </td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr><td colSpan={6} className="text-center px-2 py-6 text-dash-muted italic">Không có CID trong scope.</td></tr>
            ) : null}
          </tbody>
        </table>
        <PaginationControl page={parsed.page} pageSize={parsed.pageSize} totalRows={totalRows} />
      </section>
    </div>
  );
}
