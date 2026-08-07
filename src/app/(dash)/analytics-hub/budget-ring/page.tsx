// Analytics Hub · Budget Ring tab (RSC · Phase B).
// Header ring SVG from payload.sub.w9. List body per-CID budget efficiency contribution.
// Default sort: budgetEffPct ASC (low → top).

import { requireSession } from '@/lib/auth';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
// Timeframe v2 · Phase C — nhận `parsed.tf` (TimeframeInput) thẳng vào
// fetchDashboardData. Trước Phase C, pattern narrow-về-preset-hoặc-fallback
// thu hẹp mất custom range `{kind:'custom',...}` → URL `?from=&to=` không
// tới tầng dữ liệu.
import { redirect } from 'next/navigation';
import { visibleAccountsFilter } from '@/lib/access';
import { prisma } from '@/lib/db';
import { parseDeepLink } from '@/lib/analytics/deep-link-schema';
import { resolveSort } from '@/lib/analytics/whitelist-sort';
import { fmtUsd } from '../_components/format';
import TrackPageView from '../_components/TrackPageView';
import ExplainButton from '@/components/ExplainButton';

export const dynamic = 'force-dynamic';

type PgProps = { searchParams: Promise<Record<string, string | string[] | undefined>>; };

export default async function BudgetRingPage({ searchParams }: PgProps) {
  const session = await requireSession();
  const spRaw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spRaw)) if (typeof v === 'string') sp.set(k, v);
  const parsed = parseDeepLink('budget-ring', sp);
  const tf = parsed.tf; // TimeframeInput (preset | custom)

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
      // C3 (2026-08-06 · CANON §4b) · list body chuyển sang cùng nguồn với
      // compute-metrics: per-CID unpaid đọc balanceAmountUsd, fallback rowNet
      // (spend + otherCost + adjustment + fees) − pay. Bỏ công thức thứ 3
      // (pay − tax − fee) / spend vốn không khớp cách agg header đang tính.
      balanceAmountUsd: true,
      spendTotalUsd: true, otherCostUsd: true, adjustmentTotalUsd: true,
      feesTotalUsd: true, paymentsTotalUsd: true,
    },
    take: 500,
  });

  const rows = accounts.map((a) => {
    const bal = a.balanceAmountUsd == null ? null : Number(a.balanceAmountUsd);
    const spend = a.spendTotalUsd == null ? 0 : Number(a.spendTotalUsd);
    const other = a.otherCostUsd == null ? 0 : Number(a.otherCostUsd);
    const adj = a.adjustmentTotalUsd == null ? 0 : Number(a.adjustmentTotalUsd);
    const fees = a.feesTotalUsd == null ? 0 : Number(a.feesTotalUsd);
    const pay = a.paymentsTotalUsd == null ? 0 : Number(a.paymentsTotalUsd);
    // Total Ads GỘP spend + otherCost (CANON §4). netCost đủ 4 vế (CANON §2).
    const totalAds = spend + other;
    const rowNet = totalAds + adj + fees;
    // Ưu tiên balanceAmountUsd (§4b); fallback rowNet − pay khi NULL.
    const unpaid = bal != null ? Math.max(0, bal) : Math.max(0, rowNet - pay);
    const estimated = bal == null && unpaid > 0;
    // Mẫu số cùng hệ (§4b · FIX-6): unpaid / (unpaid + pay).
    const denom = unpaid + pay;
    const pct = denom > 0 ? (unpaid / denom) * 100 : 0;
    return { id: a.id, cid: a.cid, totalAds, pay, unpaid, pct, estimated };
  });
  // C3 · sort THEO unpaid pct: order='asc' = ít nợ trước, 'desc' = nợ cao trước.
  rows.sort((a, b) => order === 'asc' ? a.pct - b.pct : b.pct - a.pct);

  const w9 = payload.sub.w9;
  const clamped = Math.max(0, Math.min(100, w9.budgetEffPct));
  const ringPct = clamped / 100;
  const R = 60, C = 2 * Math.PI * R;
  // C3 · màu ring theo mức nợ (đảo màu — cao = xấu).
  const strokeClass = clamped >= 70 ? 'stroke-rose-500'
                    : clamped >= 30 ? 'stroke-amber-500'
                    : 'stroke-emerald-500';

  return (
    <div className="space-y-4">
      <TrackPageView action="analytics-hub.budget-ring.view" />

      <section className="rounded-xl border border-dash-border bg-dash-panel p-5 flex items-center gap-5 flex-wrap">
        <svg viewBox="0 0 160 160" role="img" aria-label={`Nợ chưa trả ${clamped.toFixed(1)}%`} className="w-32 h-32">
          <title>Vòng tròn tỷ lệ nợ chưa trả (cao = xấu)</title>
          <circle cx={80} cy={80} r={R} fill="none" strokeWidth={14} className="stroke-dash-border" />
          <circle
            cx={80} cy={80} r={R} fill="none" strokeWidth={14}
            className={strokeClass}
            strokeDasharray={`${C * ringPct} ${C * (1 - ringPct)}`}
            strokeDashoffset={C * 0.25}
            transform="rotate(-90 80 80)"
          />
          <text x={80} y={86} textAnchor="middle" fontSize={22} fontWeight={600} className="fill-dash-ink-strong">
            {clamped.toFixed(0)}%
          </text>
        </svg>
        <div className="flex-1">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div className="text-xs text-dash-muted uppercase tracking-wide">Nợ chưa trả · Hero (USD, aggregate)</div>
            <ExplainButton topic="billing-canon" />
          </div>
          <div className="mt-2 text-3xl font-semibold tabular-nums text-dash-ink-strong">{clamped.toFixed(2)}%</div>
          <div className="mt-1 text-sm text-dash-muted">
            Nợ chưa trả {fmtUsd(w9.optBudgetUsd)} · Total Ads {fmtUsd(w9.totalAdsUsd)}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-dash-border bg-dash-panel p-4 overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-dash-border text-dash-muted text-xs uppercase tracking-wide">
              <th className="text-left px-2 py-2">CID</th>
              <th className="text-right px-2 py-2">Total Ads (USD)</th>
              <th className="text-right px-2 py-2">Total Pay (USD)</th>
              <th className="text-right px-2 py-2">Nợ chưa trả (USD)</th>
              <th className="text-right px-2 py-2">Nợ %</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-dash-border last:border-0">
                <td className="text-left px-2 py-1.5 tabular-nums">{r.cid}</td>
                <td className="text-right px-2 py-1.5 tabular-nums text-dash-muted">{fmtUsd(r.totalAds)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums text-dash-muted">{fmtUsd(r.pay)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">
                  {fmtUsd(r.unpaid)}
                  {r.estimated ? <span className="ml-1 text-[10px] text-dash-muted italic">ước tính</span> : null}
                </td>
                <td className={`text-right px-2 py-1.5 tabular-nums font-semibold ${r.pct >= 70 ? 'text-rose-600' : r.pct >= 30 ? 'text-amber-600' : 'text-emerald-600'}`}>
                  {r.pct.toFixed(2)}%
                </td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr><td colSpan={5} className="text-center px-2 py-6 text-dash-muted italic">Không có CID trong scope.</td></tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}
