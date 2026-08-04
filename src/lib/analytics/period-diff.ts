// Analytics Hub · Phase B · Period-diff helpers for BillingSnapshot.
//
// Jason chốt 2026-08-05 (AMBIGUITY-STOP resolution): Option A — cash-side
// baseline for BOTH cash and accrual period diffs (schema gap in
// BillingSnapshot which lacks a `spendTotalUsd` historic column).
//
// Semantics:
//   cashPay_period_usd  = Σ_cids ( curr.paymentsTotalUsd - prev_bs.totalSpendAmountUsd )
//   accrualAds_period_usd = Σ_cids ( curr.spendTotalUsd  - prev_bs.totalSpendAmountUsd )
//   prev_bs = latest BillingSnapshot before or at :from (per CID)
//   If no prev snapshot → baseline = 0 (over-attributes lifetime to period).
//
// Feature-debt (loud in ship report): accrual baseline uses cash-side snapshot
// as approximation. Fix planned: add spendTotalUsd/taxAmountUsd/feeAmountUsd
// historic columns to BillingSnapshot (Dashboard v1.5).
//
// Kept PURE — caller feeds pre-fetched snapshot rows.

export type PeriodDiffAccount = {
  accountId: number;
  /** Current lifetime cash-side value — from ga.paymentsTotalUsd */
  currCashUsd: number;
  /** Current lifetime accrual-side value — from ga.spendTotalUsd */
  currAdsUsd: number;
  /** Latest snapshot totalSpendAmountUsd where capturedAt <= from; null if none. */
  prevBaselineUsd: number | null;
};

export type PeriodDiffResult = {
  totalPayUsd: number;
  totalAdsUsd: number;
};

/**
 * Sum period diffs across visible accounts.
 * Negative per-CID diff (curr < prev — e.g. refund/adjustment) is clamped to 0
 * at the aggregate level so the total-pay/total-ads figures stay ≥ 0.
 */
export function sumPeriodDiff(rows: readonly PeriodDiffAccount[]): PeriodDiffResult {
  let totalPay = 0;
  let totalAds = 0;
  for (const r of rows) {
    const base = r.prevBaselineUsd ?? 0;
    const payDiff = r.currCashUsd - base;
    const adsDiff = r.currAdsUsd - base;
    if (Number.isFinite(payDiff) && payDiff > 0) totalPay += payDiff;
    if (Number.isFinite(adsDiff) && adsDiff > 0) totalAds += adsDiff;
  }
  return { totalPayUsd: totalPay, totalAdsUsd: totalAds };
}

/**
 * Choose the latest BillingSnapshot BEFORE OR AT the period start.
 * Snapshots ordered by capturedAt DESC — first hit wins.
 */
export function pickPrevBaseline(
  snapshots: readonly { capturedAt: Date; totalSpendAmountUsd: number | null }[],
  from: Date,
): number | null {
  const fromMs = from.getTime();
  let best: number | null = null;
  let bestT = -Infinity;
  for (const s of snapshots) {
    const t = s.capturedAt.getTime();
    if (t <= fromMs && t > bestT && s.totalSpendAmountUsd != null) {
      bestT = t;
      best = s.totalSpendAmountUsd;
    }
  }
  return best;
}
