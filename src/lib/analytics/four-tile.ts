// Analytics Hub · Phase B · 4-tile Net Profit compute helpers (PURE).
//
// Verbatim from PLAN §6.B.2. Helpers accept pre-aggregated inputs (all
// USD, frozen at Wise rate per RULE-2). They do NOT read Prisma or
// cookies directly — the caller (RSC page) hoists reveal filter +
// membership gate outside any cache boundary (RULE-14). Test derivation
// follows PLAN spec, NOT code output (see [[feedback_cook_spec_drift_prevention]]).

export type CashPnlInput = {
  commissionUsd: number;
  totalPayUsd: number;      // cash pay = BillingSnapshot.totalSpendAmountUsd diff
  taxFeeUsd: number;
  opCostUsd: number;
};

export type AccrualPnlInput = {
  commissionUsd: number;
  // D208 · HF-1 (23/08) · v2 accrual grain. Comment CŨ sai: nói spendTotalUsd
  // diff — thực tế caller (period-diff.ts d31Active) truyền netCost diff
  // per-period (K8a D31). Sửa cả tên + comment.
  netCostAccrualUsd: number; // netCost diff per-period (period-diff.ts K8a D31 branch)
  taxFeeUsd: number;
  opCostUsd: number;
};

export type ThresholdAdvantageInput = {
  netCostAccrualUsd: number;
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
 * Cash P&L (verbatim from PLAN §6.B.2).
 *
 * ```
 * cash_pnl_usd = commission_usd_period
 *              - totalPay_usd_period     (BillingSnapshot.totalSpendAmountUsd diff)
 *              - taxFee_usd_period
 *              - opCost_usd_period       (Expense aggregate)
 * ```
 */
export function computeCashPnl(input: CashPnlInput): number {
  return input.commissionUsd - input.totalPayUsd - input.taxFeeUsd - input.opCostUsd;
}

/**
 * Accrual P&L (verbatim from PLAN §6.B.2).
 *
 * ```
 * accrual_pnl_usd = commission_usd_period
 *                 - netCostAccrual_usd_period  (netCost diff per-period · K8a D31)
 *                 - taxFee_usd_period
 *                 - opCost_usd_period
 * ```
 * D208 · HF-1: param rename → netCostAccrualUsd (grain per-period).
 */
export function computeAccrualPnl(input: AccrualPnlInput): number {
  return input.commissionUsd - input.netCostAccrualUsd - input.taxFeeUsd - input.opCostUsd;
}

/**
 * Threshold Advantage (verbatim from PLAN §6.B.2 · D21 · FIX-F7).
 *
 * ```
 * threshold_advantage_usd = netCostAccrual_usd_period - totalPay_usd_period
 * warning = threshold_advantage_usd > 0.80 × totalPay_usd_period
 * ```
 */
export function computeThresholdAdvantage(input: ThresholdAdvantageInput): ThresholdAdvantageResult {
  const advantageUsd = input.netCostAccrualUsd - input.totalPayUsd;
  const warning = input.totalPayUsd > 0 && advantageUsd > 0.80 * input.totalPayUsd;
  return { advantageUsd, warning };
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
export function computeProjectHealthMatrix(input: ProjectHealthMatrixInput): ProjectHealthMatrixResult {
  const result: ProjectHealthMatrixResult = {
    safe: 0, illusion: 0, impossible: 0, dead: 0, total: 0,
  };
  for (const row of input) {
    result.total++;
    const cashOk = row.cashPnlUsd >= 0;
    const accOk = row.accrualPnlUsd >= 0;
    if (cashOk && accOk) result.safe++;
    else if (cashOk && !accOk) result.illusion++;
    else if (!cashOk && accOk) result.impossible++;
    else result.dead++;
  }
  return result;
}

/** Bucket a single refCode row (helper for detail rendering per row). */
export function bucketOf(cashPnlUsd: number, accrualPnlUsd: number): ProjectHealthBucket {
  const cashOk = cashPnlUsd >= 0;
  const accOk = accrualPnlUsd >= 0;
  if (cashOk && accOk) return 'safe';
  if (cashOk && !accOk) return 'illusion';
  if (!cashOk && accOk) return 'impossible';
  return 'dead';
}
