// Analytics Hub · Total Pay tab (RSC · Phase B).
// Header from payload.sub.w3. List body per-CID cash pay for period.

import { requireSession } from '@/lib/auth';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
// Timeframe v2 · Phase C — `parsed.tf` là TimeframeInput; dùng thẳng.
import { resolveTimeframe } from '@/lib/dashboard/timeframe';
import { redirect } from 'next/navigation';
import { visibleAccountsFilter } from '@/lib/access';
import { prisma } from '@/lib/db';
import { parseDeepLink } from '@/lib/analytics/deep-link-schema';
import { resolveSort } from '@/lib/analytics/whitelist-sort';
import { pickPrevPaymentsBaseline } from '@/lib/analytics/period-diff';
import { fmtUsd, fmtDate } from '../_components/format';
import CurrencyCell from '../_components/CurrencyCell';
import PaginationControl from '../_components/PaginationControl';
import TrackPageView from '../_components/TrackPageView';
import { PhaseAShell } from '../_components/PhaseAShell';
import { MONEY_LABELS } from '@/lib/field-registry';

export const dynamic = 'force-dynamic';

type PgProps = { searchParams: Promise<Record<string, string | string[] | undefined>>; };

export default async function TotalPayPage({ searchParams }: PgProps) {
  const session = await requireSession();
  const spRaw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spRaw)) if (typeof v === 'string') sp.set(k, v);
  const parsed = parseDeepLink('total-pay', sp);
  const tf = parsed.tf; // TimeframeInput (preset | custom)

  let payload;
  try { payload = await fetchDashboardData(session, tf, 'AGGREGATE_DOMAIN'); }
  catch (e) { if (e instanceof MembershipInactiveError) redirect('/limbo'); throw e; }

  const filter = await visibleAccountsFilter(session);
  const range = resolveTimeframe(tf);
  // HOTFIX · use pre-built Date; `range.from` is a full ISO timestamp, not YYYY-MM-DD.
  const fromDate = range.fromDate;
  if (Number.isNaN(fromDate.getTime())) {
    throw new Error(`[total-pay] Invalid timeframe range: from=${range.from}`);
  }

  const { col, order } = resolveSort('total-pay', parsed.sort, parsed.order);

  const where = { AND: [filter, parsed.cid ? { cid: parsed.cid } : {}] };
  const [rowsBase, totalRows] = await Promise.all([
    prisma.googleAdsAccount.findMany({
      where,
      select: {
        id: true, cid: true, currency: true,
        paymentsTotalUsd: true, paymentsTotal: true,
        balanceAmount: true, balanceAmountUsd: true,
        lastPaymentDate: true, paymentThresholdAmount: true,
      },
      // Sort at DB layer for stable ORDER — period_pay computed post-fetch for accuracy.
      orderBy: col === 'cid' ? { cid: order } : col === 'lastPaymentDate' ? { lastPaymentDate: order } : col === 'balanceAmount' ? { balanceAmountUsd: order } : { paymentsTotalUsd: order },
      take: parsed.pageSize,
      skip: (parsed.page - 1) * parsed.pageSize,
    }),
    prisma.googleAdsAccount.count({ where }),
  ]);

  // Fetch prev baselines for these CIDs.
  // K10 · D31 · D83 · L22 — vế "prev" cash dùng paymentsTotalUsd (cùng hệ với
  // vế "curr" là ga.paymentsTotalUsd). Snapshot cũ (trước 15/08) có
  // paymentsTotalUsd=NULL ⇒ pickPrevPaymentsBaseline trả null ⇒ base=0
  // (D79 chấp nhận mất lịch sử; chưa golive). [HARD] CẤM totalSpendAmountUsd
  // (§N6 luật ghép hệ · pre-K10 khe hở schema đã bịt).
  const accIds = rowsBase.map((r) => r.id);
  const prevSnaps = accIds.length
    ? await prisma.billingSnapshot.findMany({
        where: { accountId: { in: accIds }, capturedAt: { lte: fromDate } },
        select: { accountId: true, capturedAt: true, paymentsTotalUsd: true },
      })
    : [];
  const prevByAcc = new Map<number, { capturedAt: Date; paymentsTotalUsd: number | null }[]>();
  for (const s of prevSnaps) {
    const list = prevByAcc.get(s.accountId) ?? [];
    list.push({ capturedAt: s.capturedAt, paymentsTotalUsd: s.paymentsTotalUsd == null ? null : Number(s.paymentsTotalUsd) });
    prevByAcc.set(s.accountId, list);
  }

  const rows = rowsBase.map((r) => {
    const curr = r.paymentsTotalUsd == null ? 0 : Number(r.paymentsTotalUsd);
    const prev = pickPrevPaymentsBaseline(prevByAcc.get(r.id) ?? [], fromDate) ?? 0;
    const periodPayUsd = Math.max(0, curr - prev);
    return { ...r, periodPayUsd, currUsd: curr };
  });

  const w3 = payload.sub.w3;

  return (
    <PhaseAShell>
    <div className="space-y-4">
      <TrackPageView action="analytics-hub.total-pay.view" />

      <section className="rounded-box border border-decorative bg-surface-panel p-5">
        <div className="text-xs text-secondary uppercase tracking-wide">{MONEY_LABELS.totalPay.label} (USD)</div>
        <div className="mt-2 text-3xl font-semibold tabular-nums text-primary">{fmtUsd(w3.totalPayUsd)}</div>
        <div className="mt-1 text-sm text-secondary">Source {w3.source} · Δ vs kỳ trước {w3.delta30dPct == null ? '—' : `${w3.delta30dPct.toFixed(2)}%`}</div>
      </section>

      <section className="rounded-box border border-decorative bg-surface-panel p-4 overflow-x-auto">
        <table className="lp-table min-w-full text-sm">
          <thead>
            <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
              <th className="text-left px-2 py-2">CID</th>
              <th className="text-right px-2 py-2">Period Pay (USD)</th>
              <th className="text-right px-2 py-2">Lifetime Pay (USD)</th>
              <th className="text-right px-2 py-2">Balance</th>
              <th className="text-left px-2 py-2">Last Pay</th>
              <th className="text-right px-2 py-2">Threshold</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-decorative last:border-0">
                <td className="text-left px-2 py-1.5 tabular-nums">{r.cid}</td>
                <td className="text-right px-2 py-1.5 tabular-nums font-semibold">{fmtUsd(r.periodPayUsd)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums text-secondary">{fmtUsd(r.currUsd)}</td>
                <CurrencyCell
                  native={r.balanceAmount == null ? null : Number(r.balanceAmount)}
                  usd={r.balanceAmountUsd == null ? null : Number(r.balanceAmountUsd)}
                  currency={r.currency ?? ''}
                />
                <td className="text-left px-2 py-1.5">{fmtDate(r.lastPaymentDate)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums text-secondary">
                  {r.paymentThresholdAmount == null ? '—' : Number(r.paymentThresholdAmount).toLocaleString()}
                </td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr><td colSpan={6} className="text-center px-2 py-6 text-secondary italic">Không có CID trong scope.</td></tr>
            ) : null}
          </tbody>
        </table>
        <PaginationControl page={parsed.page} pageSize={parsed.pageSize} totalRows={totalRows} />
      </section>
    </div>
    </PhaseAShell>
  );
}
