// Analytics Hub · Net Profit tab (RSC · Phase B).
// D26 · 4-tile FourTile (Cash P&L / Accrual P&L / Threshold Advantage / Matrix 2×2)
//     + Waterfall breakdown + Explain Dialog (MDX) + Header KPI from dashboard payload.
// R14 · does NOT wrap children in unstable_cache. fetchDashboardData owns the
//       shared cache boundary; four-tile compute uses Prisma direct with
//       pre-resolved visibleAccountsFilter (hoisted in this RSC).

import { requireSession } from '@/lib/auth';
import { evaluateWsRole } from '@/lib/rbac-gate';
import {
  fetchDashboardData,
  MembershipInactiveError,
} from '@/lib/dashboard/fetch-data';
// Timeframe v2 · Phase C — `parsed.tf` là TimeframeInput; dùng thẳng.
import { resolveTimeframe, ymdVN } from '@/lib/dashboard/timeframe';
import { redirect } from 'next/navigation';
import { Forbidden } from '@/components/errors/Forbidden';
import { visibleAccountsFilter } from '@/lib/access';
import { prisma } from '@/lib/db';
import {
  computeCashPnl,
  computeAccrualPnl,
  computeThresholdAdvantage,
  computeProjectHealthMatrix,
} from '@/lib/analytics/four-tile';
import { sumPeriodDiff, pickPrevPaymentsBaseline, pickPrevNetCostBaseline, type PeriodDiffAccount } from '@/lib/analytics/period-diff';
import { parseDeepLink } from '@/lib/analytics/deep-link-schema';
import { widenEntryDateRange, filterByEarnedMonth } from '@/lib/analytics/earned-month';
import { fmtUsd, fmtPctSigned, fmtDeltaUsd } from '../_components/format';
import TrackPageView from '../_components/TrackPageView';
import { PhaseAShell } from '../_components/PhaseAShell';
import { MONEY_LABELS } from '@/lib/field-registry';
import FourTile from './_components/FourTile';
import WaterfallChart from './_components/WaterfallChart';
import ExplainButton from '@/components/ExplainButton';
import DataHealthBanner from '@/components/data-health/DataHealthBanner';

export const dynamic = 'force-dynamic';

type PgProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function NetProfitPage({ searchParams }: PgProps) {
  const session = await requireSession();
  // L-2 gate · reveals revenue + profit → LEADER+. Non-LEADER → opaque 404 (P-D pattern).
  // K6-α V5 · 1 nguồn evaluateWsRole (D92a) — bỏ inline isElevated||hasAtLeast pattern (RULE-3).
  const { allowed: isLeaderOrAbove } = await evaluateWsRole(session, 'LEADER');
  if (!isLeaderOrAbove) {
    // Block 3 (D465/D471): role gate renders an honest 403 (was opaque 404),
    // consistent with sibling role pages (/expenses, /treasury/fund, /leaderboard).
    return <Forbidden message="Bạn không đủ quyền xem báo cáo này." backHref="/analytics-hub" />;
  }
  const spRaw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spRaw)) {
    if (typeof v === 'string') sp.set(k, v);
  }
  const parsed = parseDeepLink('net-profit', sp);
  const tf = parsed.tf; // TimeframeInput (preset | custom)

  // Header KPI from dashboard payload (RULE-9 · verbatim reuse).
  let payload;
  try {
    payload = await fetchDashboardData(session, tf, 'AGGREGATE_DOMAIN');
  } catch (e) {
    if (e instanceof MembershipInactiveError) redirect('/limbo');
    throw e;
  }
  const w5 = payload.hero.w5;

  // 4-tile compute — Prisma direct, reveal-aware, session hoisted outside cache.
  const filter = await visibleAccountsFilter(session);
  const range = resolveTimeframe(tf);
  // HOTFIX · `range.from`/`range.to` are full ISO timestamps, NOT `YYYY-MM-DD` —
  // string-concatenating a time suffix here produced Invalid Date, crashing
  // billingSnapshot.findMany with PrismaClientValidationError (digest 2104372822).
  // Use the pre-built Date objects instead. See timeframe.ts::TimeframeRange.
  const fromDate = range.fromDate;
  const toDate = range.toDate;
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
    throw new Error(`[net-profit] Invalid timeframe range: from=${range.from} to=${range.to}`);
  }

  // (A) Visible accounts current lifetime values.
  // K8b · D31 · L19 — select `netCostUsd` cho vế "curr" accrual (Total Ads ≡
  // NetCost); giữ `spendTotalUsd` chỉ để backward-compat (sumPeriodDiff dùng
  // đường D31 khi caller populate cả 2 field D31).
  const accounts = await prisma.googleAdsAccount.findMany({
    where: {
      AND: [
        filter,
        parsed.domain ? { campaigns: { some: { primaryDomain: parsed.domain } } } : {},
      ],
    },
    select: {
      id: true,
      paymentsTotalUsd: true,
      spendTotalUsd: true,
      netCostUsd: true,
      taxAmountUsd: true,
      feeAmountUsd: true,
    },
    take: 500,
  });
  const accountIds = accounts.map((a) => a.id);

  // (B) Fetch prev baseline snapshots for the visible CIDs (capturedAt <= from).
  // K8b · D31 · L19 — select `netCostUsd` cho vế "prev" ACCRUAL.
  // K10 · D31 · D83 · L22 — select `paymentsTotalUsd` cho vế "prev" CASH
  // (bịt khe hở schema 2026-08-05; đối xứng netCostUsd K8a).
  const prevSnapshots = accountIds.length > 0
    ? await prisma.billingSnapshot.findMany({
        where: {
          accountId: { in: accountIds },
          capturedAt: { lte: fromDate },
        },
        select: {
          accountId: true,
          capturedAt: true,
          netCostUsd: true,
          paymentsTotalUsd: true,
        },
      })
    : [];

  type PrevRow = { capturedAt: Date; netCostUsd: number | null; paymentsTotalUsd: number | null };
  const prevByAcc = new Map<number, PrevRow[]>();
  for (const s of prevSnapshots) {
    const list = prevByAcc.get(s.accountId) ?? [];
    list.push({
      capturedAt: s.capturedAt,
      netCostUsd: s.netCostUsd == null ? null : Number(s.netCostUsd),
      paymentsTotalUsd: s.paymentsTotalUsd == null ? null : Number(s.paymentsTotalUsd),
    });
    prevByAcc.set(s.accountId, list);
  }

  // K8b · D31 pathway ACTIVE (accrual): populate 2 field D31 cho sumPeriodDiff
  // dùng đường netCost−netCost (cùng hệ).
  // K10 · D31 pathway ACTIVE (cash): `prevBaselineUsd` giờ đọc `paymentsTotalUsd`
  // qua `pickPrevPaymentsBaseline` — cùng hệ với `currCashUsd` (paymentsTotalUsd).
  // Snapshot cũ có netCostUsd/paymentsTotalUsd=NULL ⇒ picker trả null ⇒ base=0
  // (D79: chưa golive, chấp nhận). [HARD] CẤM fallback vế nào sang
  // totalSpendAmountUsd (trộn hệ · §N6).
  // [HARD] KHÔNG LẪN 2 VẾ: `prevBaselineUsd` = CASH (payments) · `prevAdsNetCostBaselineUsd` = ACCRUAL (netCost).
  const diffRows: PeriodDiffAccount[] = accounts.map((a) => {
    const snaps = prevByAcc.get(a.id) ?? [];
    return {
      accountId: a.id,
      currCashUsd: a.paymentsTotalUsd == null ? 0 : Number(a.paymentsTotalUsd),
      currAdsUsd: a.spendTotalUsd == null ? 0 : Number(a.spendTotalUsd),
      prevBaselineUsd: pickPrevPaymentsBaseline(snaps, fromDate),
      currAdsNetCostUsd: a.netCostUsd == null ? 0 : Number(a.netCostUsd),
      prevAdsNetCostBaselineUsd: pickPrevNetCostBaseline(snaps, fromDate),
    };
  });
  const period = sumPeriodDiff(diffRows);

  // (C) taxFee — schema gap · Jason Option A · lifetime as-is (feature-debt loud in ship report).
  const taxFeeUsd = accounts.reduce(
    (s, a) => s + (a.taxAmountUsd == null ? 0 : Number(a.taxAmountUsd))
              + (a.feeAmountUsd == null ? 0 : Number(a.feeAmountUsd)),
    0,
  );

  // (D) Commission period (USD) — reuse dashboard payload aggregate (H2 · Hero luôn USD).
  //     Header KPI hero.w5 uses same range. Refetch scoped by refCode/domain if deep-link narrows.
  //     L-2b · w5.breakdown.commissionUsd is `number | null` at the payload boundary;
  //     this page is LEADER-gated (L-2) so the value is always numeric here, coalesce for TS.
  let commissionUsd: number = w5.breakdown.commissionUsd ?? 0;
  let opCostUsd = w5.breakdown.opCostUsd;

  if (parsed.refCode || parsed.domain) {
    // Deep-link scope reduction — refetch with filter.
    // L-4 N2/N4 · axis = earnedMonth. FIX-1 (2026-08-05, Rule 15) · derive YYYY-MM
    // via ymdVN(range.fromDate/toDate). NEVER `range.from.slice(0,7)` — range.from
    // is a full ISO UTC string, month at VN wall clock 1st is UTC previous month.
    // Status = RECEIVED matches N4 "chia tiền chỉ dùng cột đã nhận".
    // Use the same widened+JS-filter pipeline as fetch-data so NULL earnedMonth
    // rows survive via priorMonthOf(entryDate) fallback (FIX-2 parity).
    const fromYmd = ymdVN(range.fromDate);
    const toYmd = ymdVN(range.toDate);
    const fromYm = fromYmd.slice(0, 7);
    const toYm = toYmd.slice(0, 7);
    const wide = widenEntryDateRange(fromYmd, toYmd);
    const rawCommRows = await prisma.commissionEntry.findMany({
      where: {
        entryDate: { gte: wide.from, lte: wide.to },
        status: 'RECEIVED',
        currency: 'USD',
        offer: {
          ...(parsed.refCode ? { refCode: parsed.refCode } : {}),
          ...(parsed.domain ? { landingDomain: parsed.domain } : {}),
        },
      },
      select: { grossAmount: true, entryDate: true, earnedMonth: true },
      take: 10_000,
    });
    const commRows = filterByEarnedMonth(rawCommRows, fromYm, toYm);
    commissionUsd = commRows.reduce(
      (s, r) => s + (r.grossAmount == null ? 0 : Number(r.grossAmount)),
      0,
    );
    // Expense not per-refCode/domain — keep payload value (workspace scope).
    opCostUsd = w5.breakdown.opCostUsd;
  }

  const cashPnlUsd = computeCashPnl({
    commissionUsd,
    totalPayUsd: period.totalPayUsd,
    taxFeeUsd,
    opCostUsd,
  });
  const accrualPnlUsd = computeAccrualPnl({
    commissionUsd,
    netCostAccrualUsd: period.netCostAccrualUsd,
    taxFeeUsd,
    opCostUsd,
  });
  const advantage = computeThresholdAdvantage({
    netCostAccrualUsd: period.netCostAccrualUsd,
    totalPayUsd: period.totalPayUsd,
  });

  // (E) Per-refCode matrix — aggregate per offer.refCode via DailyRollupByOffer.
  const rollup = accountIds.length > 0
    ? await prisma.dailyRollupByOffer.findMany({
        where: {
          date: { gte: range.from, lte: range.to },
        },
        select: {
          affiliateOfferId: true,
          costUsd: true,
          commissionUsd: true,
        },
        take: 5000,
      })
    : [];
  const offerIds = Array.from(new Set(rollup.map((r) => r.affiliateOfferId)));
  const offers = offerIds.length
    ? await prisma.affiliateOffer.findMany({
        where: { id: { in: offerIds }, refCode: { not: null } },
        select: { id: true, refCode: true, landingDomain: true },
      })
    : [];
  const offerMap = new Map(offers.map((o) => [o.id, o]));

  type Agg = { cash: number; accrual: number };
  const perRef = new Map<string, Agg>();
  for (const r of rollup) {
    const o = offerMap.get(r.affiliateOfferId);
    if (!o || !o.refCode) continue;
    if (parsed.domain && o.landingDomain !== parsed.domain) continue;
    if (parsed.refCode && o.refCode !== parsed.refCode) continue;
    const key = o.refCode;
    const cur = perRef.get(key) ?? { cash: 0, accrual: 0 };
    const cost = r.costUsd == null ? 0 : Number(r.costUsd);
    const comm = r.commissionUsd == null ? 0 : Number(r.commissionUsd);
    // Per-refCode approximation: cash pnl = comm - cost; accrual pnl = comm - cost.
    // (Same value both because DailyRollupByOffer only carries costUsd, not diff.)
    cur.cash += comm - cost;
    cur.accrual += comm - cost;
    perRef.set(key, cur);
  }
  const matrixInput = Array.from(perRef.entries()).map(([refCode, a]) => ({
    refCode, cashPnlUsd: a.cash, accrualPnlUsd: a.accrual,
  }));
  const matrix = computeProjectHealthMatrix(matrixInput);

  return (
    <PhaseAShell>
    <div className="space-y-5">
      <TrackPageView action="analytics-hub.net-profit.view" />

      {/* Header KPI + Explain */}
      <section className="rounded-box border border-decorative bg-surface-panel p-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <div className="text-xs text-secondary uppercase tracking-wide flex items-center gap-2">
              Net Profit (USD)
              <ExplainButton topic="net-profit" />
            </div>
            <div className="mt-2 text-3xl font-semibold tabular-nums text-primary">
              {fmtUsd(w5.netProfitUsd)}
            </div>
            <div className="mt-1 text-sm text-secondary">
              Margin {fmtPctSigned(w5.marginPct)} · Δ vs kỳ trước {fmtDeltaUsd(w5.delta30dUsd)}
            </div>
          </div>
        </div>
      </section>

      <DataHealthBanner
        staleCount={payload.dataHealth.commissionEntriesNonUsd + payload.dataHealth.expenseEntriesNonUsd}
      />

      <FourTile
        cashPnlUsd={cashPnlUsd}
        accrualPnlUsd={accrualPnlUsd}
        advantage={advantage}
        matrix={matrix}
      />

      <WaterfallChart
        commissionUsd={commissionUsd}
        totalPayUsd={period.totalPayUsd}
        netCostAccrualUsd={period.netCostAccrualUsd}
        taxFeeUsd={taxFeeUsd}
        opCostUsd={opCostUsd}
        cashPnlUsd={cashPnlUsd}
        accrualPnlUsd={accrualPnlUsd}
      />

      {/* Monthly P&L breakdown (from payload) */}
      <section className="rounded-box border border-decorative bg-surface-panel p-4 overflow-x-auto">
        <div className="text-sm font-semibold text-primary mb-3">Monthly P&L (7 tháng gần nhất)</div>
        <table className="lp-table min-w-full text-sm">
          <thead>
            <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
              <th className="text-left px-2 py-2">Month</th>
              <th className="text-right px-2 py-2">Commission</th>
              <th className="text-right px-2 py-2">{MONEY_LABELS.totalPay.label}</th>
              <th className="text-right px-2 py-2">OpCost</th>
              <th className="text-right px-2 py-2">Net Profit</th>
            </tr>
          </thead>
          <tbody>
            {payload.w8_monthlyPL.map((m) => {
              // L-2b · netProfitUsd/commissionUsd nullable at payload boundary;
              // page is LEADER-gated so values are numeric here — coalesce for TS.
              const np = m.netProfitUsd ?? 0;
              return (
              <tr key={m.month} className="border-b border-decorative last:border-0">
                <td className="text-left px-2 py-1.5 tabular-nums">{m.month}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{fmtUsd(m.commissionUsd)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{fmtUsd(m.totalPayUsd)}</td>
                <td className="text-right px-2 py-1.5 tabular-nums">{fmtUsd(m.opCostUsd)}</td>
                <td className={'text-right px-2 py-1.5 tabular-nums font-semibold ' + (np >= 0 ? 'text-status-good-line' : 'text-status-bad-line')}>
                  {fmtUsd(m.netProfitUsd)}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </div>
    </PhaseAShell>
  );
}
