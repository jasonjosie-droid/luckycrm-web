// Dashboard V1 · Phase A · Pure compute helpers
// Formula derived from PLAN §1 D1 (budget 4-term) + DATA_CONTRACT §4.1/4.2/4.8.
// All helpers pure — no Prisma, no fetch — safe to unit-test via inline mirror.

// ─── Types ────────────────────────────────────────────────────────────

export type BudgetTermsInput = {
  totalAdsUsd: number;   // GoogleAdsAccount.paymentsTotal (lifetime aggregate)
  totalPayUsd: number;   // real ads spend after tax/fee removed
  taxUsd: number;
  feeUsd: number;
};

export type BudgetTermsOutput = {
  totalAdsUsd: number;
  totalPayUsd: number;
  taxFeeUsd: number;
  optimizedBudgetUsd: number;  // totalAdsUsd − totalPayUsd − (tax + fee)
  budgetEfficiencyPct: number;  // 100 * optimizedBudget / totalAds (0 if totalAds=0)
};

export type RoiTermsInput = {
  commissionUsd: number;
  totalPayUsd: number;       // for ROI-1 Campaign (revenue vs real spend)
  totalAdsUsd: number;       // for ROI-2 Cash-out (revenue vs paid-in)
  opCostUsd: number;         // for ROI-3 Business (revenue vs total ops cost)
  taxFeeUsd: number;
};

export type RoiTermsOutput = {
  roi1Campaign: number;      // commission / totalPay
  roi2CashOut: number;       // commission / totalAds
  roi3Business: number;      // commission / (totalPay + taxFee + opCost)
  netProfitUsd: number;      // commission − totalPay − taxFee − opCost
  marginPct: number;         // 100 * netProfit / (totalPay + opCost) — negative = loss
};

export type GatewayBucket = 'PAYPAL' | 'WISE' | 'PAYONEER' | 'CRYPTO' | 'UNKNOWN';

export type CommissionRow = {
  grossUsd: number;
  feeUsd: number;
  gatewayType: string | null;
};

export type GatewayAggregateOutput = Array<{
  gateway: GatewayBucket;
  grossUsd: number;
  feeUsd: number;
  netUsd: number;
  count: number;
  sharePct: number;
}>;

// ─── Helpers ──────────────────────────────────────────────────────────

// Prisma Decimal → number defensive coerce (mirror pattern from [[feedback_ship_patterns_au_series]]).
export function num(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function safeDiv(numer: number, denom: number): number {
  if (!denom || !Number.isFinite(denom)) return 0;
  const r = numer / denom;
  return Number.isFinite(r) ? r : 0;
}

// ─── Budget 4-term (PLAN §1 D1) ───────────────────────────────────────

/**
 * Compute Google Ads threshold-trick 4-term breakdown.
 *
 * Formula:
 *   Optimized Budget = Total Ads − Total Pay − (Tax + Fee)
 *
 * Interpretation:
 *   Total Ads     = ngưỡng 2 (paymentsTotal — cash paid in for ads)
 *   Total Pay     = ngưỡng 1 (real ads spend, tax/fee stripped)
 *   Tax + Fee     = charged separately by Google
 *   Optimized Bud = money "unlocked" via threshold trick (spend headroom)
 */
export function computeBudgetTerms(input: BudgetTermsInput): BudgetTermsOutput {
  const totalAdsUsd = num(input.totalAdsUsd);
  const totalPayUsd = num(input.totalPayUsd);
  const taxFeeUsd = num(input.taxUsd) + num(input.feeUsd);
  const optimizedBudgetUsd = totalAdsUsd - totalPayUsd - taxFeeUsd;
  const budgetEfficiencyPct = 100 * safeDiv(optimizedBudgetUsd, totalAdsUsd);
  return { totalAdsUsd, totalPayUsd, taxFeeUsd, optimizedBudgetUsd, budgetEfficiencyPct };
}

// ─── ROI 3-term + Net Profit (PLAN §1 D2 + DATA_CONTRACT §4.2) ────────

/**
 * Compute 3 distinct ROI metrics + net profit + margin.
 *
 * ROI-1 Campaign  = commission / totalPay        (how efficient the ads spend?)
 * ROI-2 Cash-out  = commission / totalAds        (how efficient the cash-in?)
 * ROI-3 Business  = commission / total OpCost    (business-level return)
 *
 * netProfit = commission − totalPay − taxFee − opCost
 * marginPct = 100 * netProfit / (totalPay + opCost)   [denominator=0 → 0]
 *
 * All returns are numbers (0 for undefined division), not ratios in [0,1].
 * Caller may format as ×N.NN or as percentage.
 */
export function computeRoiTerms(input: RoiTermsInput): RoiTermsOutput {
  const commissionUsd = num(input.commissionUsd);
  const totalPayUsd = num(input.totalPayUsd);
  const totalAdsUsd = num(input.totalAdsUsd);
  const opCostUsd = num(input.opCostUsd);
  const taxFeeUsd = num(input.taxFeeUsd);

  const roi1Campaign = safeDiv(commissionUsd, totalPayUsd);
  const roi2CashOut = safeDiv(commissionUsd, totalAdsUsd);
  const roi3Denom = totalPayUsd + taxFeeUsd + opCostUsd;
  const roi3Business = safeDiv(commissionUsd, roi3Denom);

  const netProfitUsd = commissionUsd - totalPayUsd - taxFeeUsd - opCostUsd;
  const marginPct = 100 * safeDiv(netProfitUsd, totalPayUsd + opCostUsd);

  return { roi1Campaign, roi2CashOut, roi3Business, netProfitUsd, marginPct };
}

// ─── Gateway aggregate 5 buckets (DATA_CONTRACT §4.8 + W10) ───────────

/**
 * Bucket CommissionEntry rows into 5 gateway groups + share%.
 * Buckets fixed: PAYPAL / WISE / PAYONEER / CRYPTO / UNKNOWN.
 * NULL or unrecognized gatewayType → UNKNOWN bucket.
 *
 * Rows must supply {grossUsd, feeUsd, gatewayType} pre-normalized.
 * Result always contains all 5 buckets (zero-filled when empty) —
 * caller may filter zero rows for UI.
 */
export function aggregateByGateway(rows: readonly CommissionRow[]): GatewayAggregateOutput {
  const buckets: Record<GatewayBucket, { grossUsd: number; feeUsd: number; count: number }> = {
    PAYPAL:   { grossUsd: 0, feeUsd: 0, count: 0 },
    WISE:     { grossUsd: 0, feeUsd: 0, count: 0 },
    PAYONEER: { grossUsd: 0, feeUsd: 0, count: 0 },
    CRYPTO:   { grossUsd: 0, feeUsd: 0, count: 0 },
    UNKNOWN:  { grossUsd: 0, feeUsd: 0, count: 0 },
  };

  for (const r of rows) {
    const bucket = normalizeGateway(r.gatewayType);
    buckets[bucket].grossUsd += num(r.grossUsd);
    buckets[bucket].feeUsd += num(r.feeUsd);
    buckets[bucket].count += 1;
  }

  const totalGross = Object.values(buckets).reduce((s, b) => s + b.grossUsd, 0);
  const order: GatewayBucket[] = ['PAYPAL', 'WISE', 'PAYONEER', 'CRYPTO', 'UNKNOWN'];

  return order.map((gateway) => {
    const b = buckets[gateway];
    return {
      gateway,
      grossUsd: b.grossUsd,
      feeUsd: b.feeUsd,
      netUsd: b.grossUsd - b.feeUsd,
      count: b.count,
      sharePct: 100 * safeDiv(b.grossUsd, totalGross),
    };
  });
}

function normalizeGateway(raw: string | null): GatewayBucket {
  if (!raw) return 'UNKNOWN';
  const up = raw.toUpperCase().trim();
  if (up === 'PAYPAL' || up === 'WISE' || up === 'PAYONEER' || up === 'CRYPTO') return up;
  return 'UNKNOWN';
}
