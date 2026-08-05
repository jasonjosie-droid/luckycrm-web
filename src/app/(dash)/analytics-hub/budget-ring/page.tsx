// Analytics Hub · Budget Ring tab (RSC · Phase B).
// Header ring SVG from payload.sub.w9. List body per-CID budget efficiency contribution.
// Default sort: budgetEffPct ASC (low → top).

import { requireSession } from '@/lib/auth';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
import { isTimeframe, type Timeframe } from '@/lib/dashboard/timeframe';
import { redirect } from 'next/navigation';
import { visibleAccountsFilter } from '@/lib/access';
import { prisma } from '@/lib/db';
import { parseDeepLink } from '@/lib/analytics/deep-link-schema';
import { resolveSort } from '@/lib/analytics/whitelist-sort';
import { fmtUsd } from '../_components/format';
import TrackPageView from '../_components/TrackPageView';

export const dynamic = 'force-dynamic';

type PgProps = { searchParams: Promise<Record<string, string | string[] | undefined>>; };

export default async function BudgetRingPage({ searchParams }: PgProps) {
  const session = await requireSession();
  const spRaw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spRaw)) if (typeof v === 'string') sp.set(k, v);
  const parsed = parseDeepLink('budget-ring', sp);
  const tf: Timeframe = isTimeframe(parsed.tf) ? parsed.tf : '4W';

  let payload;
  try { payload = await fetchDashboardData(session, tf, 'AGGREGATE_DOMAIN'); }
  catch (e) { if (e instanceof MembershipInactiveError) redirect('/limbo'); throw e; }

  const filter = await visibleAccountsFilter(session);
  const { order } = resolveSort('budget-ring', parsed.sort, parsed.order);

  const where = { AND: [filter, parsed.cid ? { cid: parsed.cid } : {}] };
  const accounts = await prisma.googleAdsAccount.findMany({
    where,
    select: {
      id: true, cid: true,
      spendTotalUsd: true, paymentsTotalUsd: true,
      taxAmountUsd: true, feeAmountUsd: true,
    },
    take: 500,
  });

  const rows = accounts.map((a) => {
    const spend = a.spendTotalUsd == null ? 0 : Number(a.spendTotalUsd);
    const pay = a.paymentsTotalUsd == null ? 0 : Number(a.paymentsTotalUsd);
    const tax = a.taxAmountUsd == null ? 0 : Number(a.taxAmountUsd);
    const fee = a.feeAmountUsd == null ? 0 : Number(a.feeAmountUsd);
    const effective = Math.max(0, pay - tax - fee);
    const pct = spend > 0 ? effective / spend : 0;
    return { id: a.id, cid: a.cid, spend, pay, tax, fee, effective, pct };
  });
  rows.sort((a, b) => order === 'asc' ? a.pct - b.pct : b.pct - a.pct);

  const w9 = payload.sub.w9;
  // REVIEW FIX-1b (2026-08-06) · `budgetEffPct` is a PERCENT (0..100), not a
  // ratio (0..1). Old clamp `min(1, …)` silently pinned every non-zero pct to
  // 1 → ring stuck at 100% after FIX-1 flipped alias sign to positive.
  // Clamp in native units, THEN /100 to derive the ring dash fraction.
  const ringPct = Math.max(0, Math.min(100, w9.budgetEffPct)) / 100;
  const R = 60, C = 2 * Math.PI * R;

  return (
    <div className="space-y-4">
      <TrackPageView action="analytics-hub.budget-ring.view" />

      <section className="rounded-xl border border-dash-border bg-dash-panel p-5 flex items-center gap-5 flex-wrap">
        <svg viewBox="0 0 160 160" role="img" aria-label={`Budget efficiency ${(ringPct * 100).toFixed(1)}%`} className="w-32 h-32">
          <title>Budget efficiency donut</title>
          <circle cx={80} cy={80} r={R} fill="none" strokeWidth={14} className="stroke-dash-border" />
          <circle
            cx={80} cy={80} r={R} fill="none" strokeWidth={14}
            className="stroke-emerald-500"
            strokeDasharray={`${C * ringPct} ${C * (1 - ringPct)}`}
            strokeDashoffset={C * 0.25}
            transform="rotate(-90 80 80)"
          />
          <text x={80} y={86} textAnchor="middle" fontSize={22} fontWeight={600} className="fill-dash-ink-strong">
            {(ringPct * 100).toFixed(0)}%
          </text>
        </svg>
        <div>
          <div className="text-xs text-dash-muted uppercase tracking-wide">Budget Efficiency · Hero (USD, aggregate)</div>
          <div className="mt-2 text-3xl font-semibold tabular-nums text-dash-ink-strong">{(ringPct * 100).toFixed(2)}%</div>
          <div className="mt-1 text-sm text-dash-muted">
            Optimized budget {fmtUsd(w9.optBudgetUsd)} · Total Ads {fmtUsd(w9.totalAdsUsd)}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-dash-border bg-dash-panel p-4 overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-dash-border text-dash-muted text-xs uppercase tracking-wide">
              <th className="text-left px-2 py-2">CID</th>
              <th className="text-right px-2 py-2">Effective Pay (USD)</th>
              <th className="text-right px-2 py-2">Lifetime Ads (USD)</th>
              <th className="text-right px-2 py-2">Efficiency</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-dash-border last:border-0">
                <td className="text-left px-2 py-1.5 tabular-nums">{r.cid}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{fmtUsd(r.effective)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums text-dash-muted">{fmtUsd(r.spend)}</td>
                <td className={`text-right px-2 py-1.5 tabular-nums font-semibold ${r.pct >= 0.85 ? 'text-emerald-600' : r.pct >= 0.6 ? 'text-amber-600' : 'text-rose-600'}`}>
                  {(r.pct * 100).toFixed(2)}%
                </td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr><td colSpan={4} className="text-center px-2 py-6 text-dash-muted italic">Không có CID trong scope.</td></tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}
