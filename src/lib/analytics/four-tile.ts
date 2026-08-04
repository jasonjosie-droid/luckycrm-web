// Analytics Hub · Phase A · 4-tile Net Profit compute helpers (SKELETON).
//
// Phase A ships type signatures + JSDoc only. Phase B lands the pure
// TypeScript implementation of the SQL recipes in DATA_CONTRACT §4
// (Cash P&L, Accrual P&L, Threshold Advantage, Project Health Matrix
// 2×2 bucketing) verbatim from PLAN §6.B.2.
//
// The helpers are pure functions that receive pre-aggregated inputs
// (all USD, all frozen at Wise rate per RULE-2). They do NOT read
// Prisma or cookies directly — the caller (RSC page) hoists reveal
// filter + membership gate outside any cache boundary (RULE-14).
//
// DO NOT IMPLEMENT here in Phase A. Phase B cook session will:
//   1. Recite formula verbatim from PLAN §6.B.2 during ACK gate.
//   2. Replace the `throw new Error('phase-b')` bodies with pure code.
//   3. Add tests/analytics-four-tile.test.mjs assertions derived from
//      the spec (NOT from the code output) — see
//      [[feedback_cook_spec_drift_prevention]].

export type CashPnlInput = {
  commissionUsd: number;
  totalPayUsd: number;      // cash pay = BillingSnapshot.totalSpendAmountUsd diff
  taxFeeUsd: number;
  opCostUsd: number;
};

export type AccrualPnlInput = {
  commissionUsd: number;
  totalAdsUsd: number;      // accrual pay = GoogleAdsAccount.spendTotalUsd diff
  taxFeeUsd: number;
  opCostUsd: number;
};

export type ThresholdAdvantageInput = {
  totalAdsUsd: number;
  totalPayUsd: number;
};

export type ThresholdAdvantageResult = {
  advantageUsd: number;
  warning: boolean;         // true when advantage > 0.80 × cash pay (D21 · FIX-F7)
};

export type ProjectHealthBucket = 'safe' | 'illusion' | 'impossible' | 'dead';

export type ProjectHealthMatrixInput = ReadonlyArray<{
  refCode: string;
  cashPnlUsd: number;
  accrualPnlUsd: number;
}>;

export type ProjectHealthMatrixResult = {
  safe: number;
  illusion: number;
  impossible: number;
  dead: number;
  total: number;
};

/**
 * Cash P&L (verbatim from PLAN §6.B.2 · Phase B implementation).
 *
 * ```
 * cash_pnl_usd = commission_usd_period
 *              - totalPay_usd_period     (BillingSnapshot.totalSpendAmountUsd diff)
 *              - taxFee_usd_period
 *              - opCost_usd_period       (Expense aggregate)
 * ```
 */
export function computeCashPnl(_input: CashPnlInput): number {
  throw new Error('four-tile.computeCashPnl: not implemented — Phase B (PLAN §6.B.2 verbatim)');
}

/**
 * Accrual P&L (verbatim from PLAN §6.B.2 · Phase B implementation).
 *
 * ```
 * accrual_pnl_usd = commission_usd_period
 *                 - totalAds_usd_period  (GoogleAdsAccount.spendTotalUsd diff)
 *                 - taxFee_usd_period
 *                 - opCost_usd_period
 * ```
 */
export function computeAccrualPnl(_input: AccrualPnlInput): number {
  throw new Error('four-tile.computeAccrualPnl: not implemented — Phase B (PLAN §6.B.2 verbatim)');
}

/**
 * Threshold Advantage (verbatim from PLAN §6.B.2 · D21 · FIX-F7 threshold trigger).
 *
 * ```
 * threshold_advantage_usd = totalAds_usd_period - totalPay_usd_period
 * warning = threshold_advantage_usd > 0.80 × totalPay_usd_period
 * ```
 */
export function computeThresholdAdvantage(_input: ThresholdAdvantageInput): ThresholdAdvantageResult {
  throw new Error('four-tile.computeThresholdAdvantage: not implemented — Phase B (D21 · FIX-F7)');
}

/**
 * Project Health Matrix 2×2 (verbatim from PLAN §6.B.2).
 *
 * ```
 * For each refCode in visible:
 *   bucket =
 *     cash>=0 && accrual>=0 → "safe"
 *     cash>=0 && accrual<0  → "illusion"
 *     cash<0  && accrual>=0 → "impossible"
 *     cash<0  && accrual<0  → "dead"
 * matrix = { safe, illusion, impossible, dead }
 * ```
 *
 * Empty state (total = 0) is signalled by UI via `total === 0` — chip
 * copy per FIX-F8 ("Chưa có dự án khớp scope").
 */
export function computeProjectHealthMatrix(_input: ProjectHealthMatrixInput): ProjectHealthMatrixResult {
  throw new Error('four-tile.computeProjectHealthMatrix: not implemented — Phase B (PLAN §6.B.2 verbatim)');
}
