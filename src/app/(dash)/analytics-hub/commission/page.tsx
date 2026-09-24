// Analytics Hub · Commission tab (RSC · Phase B).
// Header KPI = payload.hero.w6 (verbatim from dashboard cache · RULE-9).
// List body: CommissionEntry LEFT JOIN AffiliateOffer, filter gateway/cid/refCode/domain.
// L-4 (2026-08-05, N2/N4) · axis = earnedMonth (kỳ phát sinh), filtered via same
// widened-SQL + JS-post-filter pipeline as fetch-data.ts so rows with
// earnedMonth=NULL (pre-backfill) stay visible via priorMonthOf(entryDate) fallback.
// N4 · added earnedMonth, status, receivedAt columns + hero pill for pending total.

import { requireSession } from '@/lib/auth';
import { evaluateWsRole } from '@/lib/rbac-gate';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
// Timeframe v2 · Phase C — `parsed.tf` là TimeframeInput; dùng thẳng.
import { resolveTimeframe, ymdVN } from '@/lib/dashboard/timeframe';
import { redirect } from 'next/navigation';
import { Forbidden } from '@/components/errors/Forbidden';
import { visibleCidList } from '@/lib/access';
import { prisma } from '@/lib/db';
import { parseDeepLink } from '@/lib/analytics/deep-link-schema';
import { resolveSort } from '@/lib/analytics/whitelist-sort';
import {
  widenEntryDateRange,
  filterByEarnedMonth,
  isReceivedStatus,
  isPendingLikeStatus,
} from '@/lib/analytics/earned-month';
import { fmtUsd, fmtDate } from '../_components/format';
import CurrencyCell from '../_components/CurrencyCell';
import PaginationControl from '../_components/PaginationControl';
import TrackPageView from '../_components/TrackPageView';
import { PhaseAShell } from '../_components/PhaseAShell';

export const dynamic = 'force-dynamic';

type PgProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function CommissionPage({ searchParams }: PgProps) {
  const session = await requireSession();
  // L-2 gate · reveals commission revenue → LEADER+. Non-LEADER → opaque 404.
  // K6-α V5 · 1 nguồn evaluateWsRole (D92a) — bỏ inline isElevated||hasAtLeast pattern (RULE-3).
  const { allowed: isLeaderOrAbove } = await evaluateWsRole(session, 'LEADER');
  if (!isLeaderOrAbove) {
    // Block 3 (D465/D471): role gate renders an honest 403 (was opaque 404),
    // consistent with sibling role pages (/expenses, /treasury/fund, /leaderboard).
    return <Forbidden message="Bạn không đủ quyền xem báo cáo này." backHref="/analytics-hub" />;
  }
  const spRaw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spRaw)) if (typeof v === 'string') sp.set(k, v);
  const parsed = parseDeepLink('commission', sp);
  const tf = parsed.tf; // TimeframeInput (preset | custom)

  let payload;
  try { payload = await fetchDashboardData(session, tf, 'AGGREGATE_DOMAIN'); }
  catch (e) { if (e instanceof MembershipInactiveError) redirect('/limbo'); throw e; }

  const range = resolveTimeframe(tf);
  const visibleCids = await visibleCidList(session);
  const { col, order } = resolveSort('commission', parsed.sort, parsed.order);

  // Sort col mapping to Prisma field.
  const ceOrderMap: Record<string, 'entryDate' | 'grossAmount' | 'gatewayType'> = {
    entryDate: 'entryDate',
    grossAmount: 'grossAmount',
    gateway: 'gatewayType',
  };
  const aoOrderMap: Record<string, 'refCode' | 'landingDomain'> = {
    refCode: 'refCode',
    domain: 'landingDomain',
  };

  // L-4 N2 (FIX-1 · 2026-08-05) · earnedMonth window derived from range.fromDate/toDate.
  // Do NOT slice range.from/range.to — those are ISO UTC strings; string-slice yields
  // the UTC month, which is off by 1 at VN month boundaries (regression of Invalid-Date
  // hotfix 4fad0ea). Route every YYYY-MM extraction through ymdVN(Date) first (Rule 15).
  const fromYmd = ymdVN(range.fromDate);
  const toYmd = ymdVN(range.toDate);
  const fromYm = fromYmd.slice(0, 7);
  const toYm = toYmd.slice(0, 7);

  // FIX-2 · Same pipeline as fetch-data.ts: widen entryDate at SQL, filter in JS by
  // earnedMonthOf(). Prevents the "WHERE earnedMonth = NULL removes rows" mismatch
  // where hero KPI counted a row that the list below dropped. Rows pre-backfill still
  // survive via priorMonthOf(entryDate) fallback inside earnedMonthOf().
  const wide = widenEntryDateRange(fromYmd, toYmd);
  const whereBase = {
    entryDate: { gte: wide.from, lte: wide.to },
    ...(visibleCids ? { OR: [{ matchedCid: { in: visibleCids } }, { matchedCid: null }] } : {}),
    ...(parsed.gateway ? { gatewayType: parsed.gateway } : {}),
    ...(parsed.cid ? { matchedCid: parsed.cid } : {}),
    ...((parsed.refCode || parsed.domain)
      ? {
          offer: {
            ...(parsed.refCode ? { refCode: parsed.refCode } : {}),
            ...(parsed.domain ? { landingDomain: parsed.domain } : {}),
          },
        }
      : {}),
  } as const;

  // Default sort: earnedMonth DESC — but tie-break with entryDate DESC because
  // pre-backfill rows have earnedMonth=NULL which sorts LAST under DESC, and we
  // want the fallback bucket to line up with typed rows within the same visible page.
  const orderBy = ceOrderMap[col]
    ? [{ [ceOrderMap[col]]: order }]
    : aoOrderMap[col]
    ? [{ offer: { [aoOrderMap[col]]: order } }]
    : [{ earnedMonth: 'desc' as const }, { entryDate: 'desc' as const }];

  // Fetch WIDER: apply the earned-month filter + pagination in JS after fetch so
  // page count matches list count. `take: 10_000` bounds worst case; adjust if
  // production earnedMonth window overflows (very unlikely under monthly cadence).
  const rawRows = await prisma.commissionEntry.findMany({
    where: whereBase,
    select: {
      id: true,
      entryDate: true,
      earnedMonth: true,
      receivedAt: true,
      status: true,
      backfilled: true,
      gatewayType: true,
      grossAmount: true,
      currency: true,
      matchedCid: true,
      offer: { select: { offerName: true, refCode: true, landingDomain: true, affiliateNetwork: true } },
    },
    orderBy,
    take: 10_000,
  });
  const filteredRows = filterByEarnedMonth(rawRows, fromYm, toYm);
  const totalRows = filteredRows.length;
  const pageStart = (parsed.page - 1) * parsed.pageSize;
  const rows = filteredRows.slice(pageStart, pageStart + parsed.pageSize);

  // N4 · Aggregate two revenue totals in the SAME filtered set — no separate SQL
  // aggregate. Keeps hero pills and the list body driven by identical row set,
  // so page counts and totals never disagree.
  let receivedTotal = 0;
  let pendingTotal = 0;
  for (const r of filteredRows) {
    const g = Number(r.grossAmount ?? 0);
    if (isReceivedStatus(r)) receivedTotal += g;
    if (isPendingLikeStatus(r)) pendingTotal += g;
  }

  const w6 = payload.hero.w6;

  return (
    <PhaseAShell>
    <div className="space-y-4">
      <TrackPageView action="analytics-hub.commission.view" />

      <section className="rounded-box border border-decorative bg-surface-panel p-5">
        <div className="text-xs text-secondary uppercase tracking-wide">Commission (USD)</div>
        <div className="mt-2 text-3xl font-semibold tabular-nums text-primary">{fmtUsd(w6.commissionUsd)}</div>
        <div className="mt-1 text-sm text-secondary">
          {/* L-2c · w6.roi1Avg + w6.delta30dPct nullable at payload boundary; this
               page is LEADER-gated (L-2) so values are numeric here, coalesce for TS. */}
          ROI-1 avg {((w6.roi1Avg ?? 0) * 100).toFixed(2)}% · Δ vs kỳ trước {(w6.delta30dPct ?? 0).toFixed(2)}%
        </div>
        {/* L-4 N4 · Two revenue totals for the current earnedMonth window.
            Đã nhận = RECEIVED chỉ. Gồm dự kiến = RECEIVED+PENDING+APPROVED.
            Chia tiền Founder CHỈ dùng cột "đã nhận". */}
        <div className="mt-3 flex gap-4 flex-wrap text-sm">
          <div className="px-3 py-2 rounded bg-status-good-bg border border-status-good-line">
            <div className="text-xs text-secondary">Lãi (đã nhận · RECEIVED)</div>
            <div className="font-semibold tabular-nums">{receivedTotal.toLocaleString()}</div>
          </div>
          <div className="px-3 py-2 rounded bg-status-warn-bg border border-status-warn-line">
            <div className="text-xs text-secondary">Lãi (gồm dự kiến · +PENDING/APPROVED)</div>
            <div className="font-semibold tabular-nums">{pendingTotal.toLocaleString()}</div>
            {pendingTotal > receivedTotal && (
              <div className="text-xs text-secondary">
                +{(pendingTotal - receivedTotal).toLocaleString()} chưa nhận
              </div>
            )}
          </div>
        </div>
        <div className="mt-2 text-xs text-secondary italic">
          Trục kỳ = <code>earnedMonth</code> (N2 · kỳ phát sinh). Chia tiền dùng cột đã nhận (N4).
        </div>
      </section>

      <section className="rounded-box border border-decorative bg-surface-panel p-4 overflow-x-auto">
        <table className="lp-table min-w-full text-sm">
          <thead>
            <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
              {/* L-4 N2 · earnedMonth = KỲ PHÁT SINH (accounting axis). */}
              <th className="text-left px-2 py-2" title="Kỳ phát sinh — trục kế toán N2">Kỳ</th>
              <th className="text-left px-2 py-2">Date</th>
              <th className="text-left px-2 py-2" title="Ngày thực nhận (N2)">Nhận</th>
              <th className="text-left px-2 py-2">Trạng thái</th>
              <th className="text-left px-2 py-2">Gateway</th>
              <th className="text-left px-2 py-2">Offer / RefCode</th>
              <th className="text-left px-2 py-2">CID</th>
              <th className="text-right px-2 py-2">Gross</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-decorative last:border-0">
                <td className="text-left px-2 py-1.5 tabular-nums">
                  {r.earnedMonth ?? '—'}
                  {r.backfilled && (
                    <span
                      className="ml-1 text-[10px] text-secondary"
                      title="Suy diễn từ entryDate (net-30). Sửa tay nếu sai."
                    >
                      ~
                    </span>
                  )}
                </td>
                <td className="text-left px-2 py-1.5 tabular-nums">{fmtDate(r.entryDate)}</td>
                <td className="text-left px-2 py-1.5 tabular-nums text-xs text-secondary">
                  {r.receivedAt ? r.receivedAt.toISOString().slice(0, 10) : '—'}
                </td>
                <td className="text-left px-2 py-1.5">
                  <span
                    className={'text-[11px] px-1.5 py-0.5 rounded ' + (
                      r.status === 'RECEIVED' ? 'bg-status-good-bg text-status-good-fg' :
                      r.status === 'PENDING'  ? 'bg-status-warn-bg text-status-warn-fg' :
                      r.status === 'APPROVED' ? 'bg-status-info-bg text-status-info-fg' :
                      r.status === 'DECLINED' ? 'bg-status-bad-bg text-status-bad-fg' :
                      'text-secondary'
                    )}
                  >
                    {r.status}
                  </span>
                </td>
                <td className="text-left px-2 py-1.5">{r.gatewayType ?? '—'}</td>
                <td className="text-left px-2 py-1.5">
                  <div className="text-primary">{r.offer?.offerName ?? '—'}</div>
                  <div className="text-[11px] text-secondary">
                    {r.offer?.refCode ?? '—'} · {r.offer?.landingDomain ?? '—'}
                  </div>
                </td>
                <td className="text-left px-2 py-1.5 tabular-nums">{r.matchedCid ?? '—'}</td>
                <CurrencyCell
                  native={r.grossAmount == null ? null : Number(r.grossAmount)}
                  usd={r.currency === 'USD' && r.grossAmount != null ? Number(r.grossAmount) : null}
                  currency={r.currency}
                />
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr><td colSpan={8} className="text-center px-2 py-6 text-secondary italic">Không có entry khớp filter.</td></tr>
            ) : null}
          </tbody>
        </table>
        <PaginationControl page={parsed.page} pageSize={parsed.pageSize} totalRows={totalRows} />
      </section>
    </div>
    </PhaseAShell>
  );
}
