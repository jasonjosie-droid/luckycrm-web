// Analytics Hub · Commission tab (RSC · Phase B).
// Header KPI = payload.hero.w6 (verbatim from dashboard cache · RULE-9).
// List body: CommissionEntry LEFT JOIN AffiliateOffer, filter gateway/cid/refCode/domain.
// L-4 (2026-08-05, N2/N4) · axis moved from entryDate → earnedMonth for filtering
// and default sort. Rows without earnedMonth (not-yet-backfilled) are filtered
// out — run scripts/backfill-commission-earned-month.mjs BEFORE this ships.
// N4 · added earnedMonth, status, receivedAt columns + hero pill for pending total.

import { requireSession, getEffectiveRole, hasAtLeast } from '@/lib/auth';
import { recordProbe } from '@/lib/access-alert';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
import { isTimeframe, type Timeframe, resolveTimeframe } from '@/lib/dashboard/timeframe';
import { redirect, notFound } from 'next/navigation';
import { visibleCidList } from '@/lib/access';
import { prisma } from '@/lib/db';
import { parseDeepLink } from '@/lib/analytics/deep-link-schema';
import { resolveSort } from '@/lib/analytics/whitelist-sort';
import { fmtUsd, fmtDate } from '../_components/format';
import CurrencyCell from '../_components/CurrencyCell';
import PaginationControl from '../_components/PaginationControl';
import TrackPageView from '../_components/TrackPageView';

export const dynamic = 'force-dynamic';

type PgProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function CommissionPage({ searchParams }: PgProps) {
  const session = await requireSession();
  // L-2 gate · reveals commission revenue → LEADER+. Non-LEADER → opaque 404.
  const { wsRole } = await getEffectiveRole(session);
  const isLeaderOrAbove = session.isSystem || (!!wsRole && hasAtLeast(wsRole, 'LEADER'));
  if (!isLeaderOrAbove) {
    await recordProbe(session, { kind: 'RESTRICTED_ROUTE', target: '/analytics-hub/commission' }).catch(() => {});
    notFound();
  }
  const spRaw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spRaw)) if (typeof v === 'string') sp.set(k, v);
  const parsed = parseDeepLink('commission', sp);
  const tf: Timeframe = isTimeframe(parsed.tf) ? parsed.tf : '4W';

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

  // L-4 N2 · Filter by earnedMonth (kỳ phát sinh) not entryDate.
  // range.from/to = "YYYY-MM-DD"; convert to "YYYY-MM" for earnedMonth axis.
  const fromYm = range.from.slice(0, 7);
  const toYm = range.to.slice(0, 7);
  const where = {
    earnedMonth: { gte: fromYm, lte: toYm },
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

  // Default sort: earnedMonth DESC (kỳ mới nhất trước) + entryDate as tiebreaker.
  const orderBy = ceOrderMap[col]
    ? [{ [ceOrderMap[col]]: order }]
    : aoOrderMap[col]
    ? [{ offer: { [aoOrderMap[col]]: order } }]
    : [{ earnedMonth: 'desc' as const }, { entryDate: 'desc' as const }];

  // L-4 N4 · Aggregate two revenue totals for hero display (Lãi đã nhận vs gồm dự kiến).
  const [rows, totalRows, receivedAgg, pendingAgg] = await Promise.all([
    prisma.commissionEntry.findMany({
      where,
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
      take: parsed.pageSize,
      skip: (parsed.page - 1) * parsed.pageSize,
    }),
    prisma.commissionEntry.count({ where }),
    prisma.commissionEntry.aggregate({
      where: { ...where, status: 'RECEIVED' },
      _sum: { grossAmount: true },
    }),
    prisma.commissionEntry.aggregate({
      where: { ...where, status: { in: ['RECEIVED', 'PENDING', 'APPROVED'] } },
      _sum: { grossAmount: true },
    }),
  ]);
  const receivedTotal = Number(receivedAgg._sum.grossAmount ?? 0);
  const pendingTotal = Number(pendingAgg._sum.grossAmount ?? 0);

  const w6 = payload.hero.w6;

  return (
    <div className="space-y-4">
      <TrackPageView action="analytics-hub.commission.view" />

      <section className="rounded-xl border border-dash-border bg-dash-panel p-5">
        <div className="text-xs text-dash-muted uppercase tracking-wide">Commission · Hero (USD)</div>
        <div className="mt-2 text-3xl font-semibold tabular-nums text-dash-ink-strong">{fmtUsd(w6.commissionUsd)}</div>
        <div className="mt-1 text-sm text-dash-muted">
          {/* L-2c · w6.roi1Avg + w6.delta30dPct nullable at payload boundary; this
               page is LEADER-gated (L-2) so values are numeric here, coalesce for TS. */}
          ROI-1 avg {((w6.roi1Avg ?? 0) * 100).toFixed(2)}% · Δ30d {(w6.delta30dPct ?? 0).toFixed(2)}%
        </div>
        {/* L-4 N4 · Two revenue totals for the current earnedMonth window.
            Đã nhận = RECEIVED chỉ. Gồm dự kiến = RECEIVED+PENDING+APPROVED.
            Chia tiền Founder CHỈ dùng cột "đã nhận". */}
        <div className="mt-3 flex gap-4 flex-wrap text-sm">
          <div className="px-3 py-2 rounded bg-green-50 border border-green-200">
            <div className="text-xs text-dash-muted">Lãi (đã nhận · RECEIVED)</div>
            <div className="font-semibold tabular-nums">{receivedTotal.toLocaleString()}</div>
          </div>
          <div className="px-3 py-2 rounded bg-amber-50 border border-amber-200">
            <div className="text-xs text-dash-muted">Lãi (gồm dự kiến · +PENDING/APPROVED)</div>
            <div className="font-semibold tabular-nums">{pendingTotal.toLocaleString()}</div>
            {pendingTotal > receivedTotal && (
              <div className="text-xs text-dash-muted">
                +{(pendingTotal - receivedTotal).toLocaleString()} chưa nhận
              </div>
            )}
          </div>
        </div>
        <div className="mt-2 text-xs text-dash-muted italic">
          Trục kỳ = <code>earnedMonth</code> (N2 · kỳ phát sinh). Chia tiền dùng cột đã nhận (N4).
        </div>
      </section>

      <section className="rounded-xl border border-dash-border bg-dash-panel p-4 overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-dash-border text-dash-muted text-xs uppercase tracking-wide">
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
              <tr key={r.id} className="border-b border-dash-border last:border-0">
                <td className="text-left px-2 py-1.5 tabular-nums">
                  {r.earnedMonth ?? '—'}
                  {r.backfilled && (
                    <span
                      className="ml-1 text-[10px] text-dash-muted"
                      title="Suy diễn từ entryDate (net-30). Sửa tay nếu sai."
                    >
                      ~
                    </span>
                  )}
                </td>
                <td className="text-left px-2 py-1.5 tabular-nums">{fmtDate(r.entryDate)}</td>
                <td className="text-left px-2 py-1.5 tabular-nums text-xs text-dash-muted">
                  {r.receivedAt ? r.receivedAt.toISOString().slice(0, 10) : '—'}
                </td>
                <td className="text-left px-2 py-1.5">
                  <span
                    className={`text-[11px] px-1.5 py-0.5 rounded ${
                      r.status === 'RECEIVED' ? 'bg-green-100 text-green-800' :
                      r.status === 'PENDING'  ? 'bg-yellow-100 text-yellow-800' :
                      r.status === 'APPROVED' ? 'bg-blue-100 text-blue-800' :
                      r.status === 'DECLINED' ? 'bg-red-100 text-red-800' :
                      'text-dash-muted'
                    }`}
                  >
                    {r.status}
                  </span>
                </td>
                <td className="text-left px-2 py-1.5">{r.gatewayType ?? '—'}</td>
                <td className="text-left px-2 py-1.5">
                  <div className="text-dash-ink">{r.offer?.offerName ?? '—'}</div>
                  <div className="text-[11px] text-dash-muted">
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
              <tr><td colSpan={8} className="text-center px-2 py-6 text-dash-muted italic">Không có entry khớp filter.</td></tr>
            ) : null}
          </tbody>
        </table>
        <PaginationControl page={parsed.page} pageSize={parsed.pageSize} totalRows={totalRows} />
      </section>
    </div>
  );
}
