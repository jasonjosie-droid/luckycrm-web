// Dashboard V1 · Pure compute helpers
// Canonical definitions: docs/BILLING_CANON.md §4/§5.
// All helpers pure — no Prisma, no fetch — safe to unit-test.
//
// HF-1 (D209 · 23/08): budget helper đã DI DỜI sang sidecar
// `./budget-terms.mjs` + `.d.mts` — test hành vi import THẲNG từ source
// thật (feedback_test_guard_reads_source). MỘT hàm cho MỘT semantic input:
// netCost per-workspace (D208 · netCostWorkspaceUsd).
// Re-export type BudgetTermsOutput cho consumer đang import từ file này.

export type { BudgetTermsOutput } from './budget-terms.d.mts';

// ─── Types ────────────────────────────────────────────────────────────

// CANON §4/§5 · ROI input.
//   commissionEarnedUsd   = hoa hồng KỲ (mọi status) — dùng cho dồn tích
//   commissionReceivedUsd = hoa hồng RECEIVED — dùng cho tiền mặt
//   netCostUsd (per-workspace) → mẫu số dồn tích
//   totalPayUsd                → mẫu số tiền mặt (CANON §5 luật ghép hệ)
export type RoiTermsInput = {
  commissionUsd: number;     // legacy alias (= commissionEarnedUsd)
  totalPayUsd: number;       // paymentsTotalUsd (independent source)
  gatewayFeeUsd: number;
  opCostUsd: number;
  // Optional canonical inputs (CANON §4). When omitted, dồn tích fields
  // fall back to the legacy semantics so pre-migration callers still compile.
  commissionEarnedUsd?: number;
  commissionReceivedUsd?: number;
  netCostUsd?: number;
};

export type RoiTermsOutput = {
  /** @deprecated CANON §4/§5. `commission / totalPay` mixes accrual & cash. Use `roiAccrual` (comm kỳ / netCost) or `roiCash` (comm received / totalPay). */
  roi1Campaign: number;
  /** @deprecated CANON §4/§5. Historical "cash-out ROI". */
  roi2CashOut: number;
  /** @deprecated CANON §4/§5. Business ROI — see `pnlCash / (totalPay + opCost)`. */
  roi3Business: number;
  /** @deprecated CANON §4. Legacy field mirrors `pnlCash` when omitted inputs. */
  netProfitUsd: number;
  /** @deprecated CANON §4. Margin on legacy netProfit. */
  marginPct: number;
  // CANON §4 canonical outputs (BILLING_CANON §5 luật ghép hệ).
  roiAccrual: number;   // commissionEarnedUsd  / netCostUsd
  roiCash: number;      // commissionReceivedUsd / totalPayUsd
  pnlAccrual: number;   // commissionEarnedUsd  − netCostUsd − gatewayFee − opCost
  pnlCash: number;      // commissionReceivedUsd − totalPayUsd − gatewayFee − opCost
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

// ─── Budget / Total Bonus (CANON §4) ──────────────────────────────────
// HF-1: DI DỜI sang sidecar `./budget-terms.mjs` (D209). Xem re-export ở đầu file.

// ─── ROI / P&L (CANON §4/§5) ──────────────────────────────────────────

/**
 * Compute ROI and P&L in BOTH accounting systems (CANON §5 luật ghép hệ).
 *
 *   Dồn tích (accrual)      Tiền mặt (cash)
 *   ─────────────────       ─────────────────
 *   commissionEarnedUsd     commissionReceivedUsd  (numerator)
 *   netCostUsd              totalPayUsd            (denominator)
 *
 *   roiAccrual = commissionEarnedUsd  / netCostUsd
 *   roiCash    = commissionReceivedUsd / totalPayUsd
 *   pnlAccrual = commissionEarnedUsd  − netCostUsd  − gatewayFee − opCost
 *   pnlCash    = commissionReceivedUsd − totalPayUsd − gatewayFee − opCost
 *
 * When caller omits the canonical inputs, the accrual/cash halves fall back
 * to legacy `commissionUsd` / `totalPayUsd` so pre-migration callers still
 * compile (they simply get pnlAccrual == pnlCash).
 *
 * Legacy roi1/roi2/roi3/netProfitUsd are computed unchanged to keep Phase B
 * dashboards ticking through the transition. See RoiTermsOutput @deprecated.
 */
export function computeRoiTerms(input: RoiTermsInput): RoiTermsOutput {
  const commissionUsd = num(input.commissionUsd);
  const totalPayUsd = num(input.totalPayUsd);
  const gatewayFeeUsd = num(input.gatewayFeeUsd);
  const opCostUsd = num(input.opCostUsd);

  const commissionEarnedUsd = input.commissionEarnedUsd != null
    ? num(input.commissionEarnedUsd)
    : commissionUsd;
  const commissionReceivedUsd = input.commissionReceivedUsd != null
    ? num(input.commissionReceivedUsd)
    : commissionUsd;
  const netCostUsd = input.netCostUsd != null
    ? num(input.netCostUsd)
    : totalPayUsd;

  // Legacy (kept for one release).
  const roi1Campaign = safeDiv(commissionUsd, totalPayUsd);
  const roi2CashOut = safeDiv(commissionUsd - gatewayFeeUsd, totalPayUsd);
  const netProfitUsd = commissionUsd - totalPayUsd - gatewayFeeUsd - opCostUsd;
  const roi3Denom = totalPayUsd + opCostUsd;
  const roi3Business = safeDiv(netProfitUsd, roi3Denom);
  const marginPct = 100 * safeDiv(netProfitUsd, roi3Denom);

  // Canonical (CANON §5).
  const roiAccrual = safeDiv(commissionEarnedUsd, netCostUsd);
  const roiCash = safeDiv(commissionReceivedUsd, totalPayUsd);
  const pnlAccrual = commissionEarnedUsd - netCostUsd - gatewayFeeUsd - opCostUsd;
  const pnlCash = commissionReceivedUsd - totalPayUsd - gatewayFeeUsd - opCostUsd;

  return {
    roi1Campaign, roi2CashOut, roi3Business, netProfitUsd, marginPct,
    roiAccrual, roiCash, pnlAccrual, pnlCash,
  };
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
