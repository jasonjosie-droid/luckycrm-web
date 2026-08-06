// Dashboard V1 · Pure compute helpers
// Canonical definitions: docs/BILLING_CANON.md §4/§5.
// All helpers pure — no Prisma, no fetch — safe to unit-test via inline mirror.

// ─── Types ────────────────────────────────────────────────────────────

// CANON §4 · Input to the budget/nợ block.
//   totalAdsUsd = spendTotal (chi tiêu quảng cáo) — column spendTotalUsd
//   totalPayUsd = paymentsTotal settled (tiền THẬT đã trả) — column paymentsTotalUsd
//   tax + fee   = feesTotal breakdown (VAT + DST + Regulatory…), fallback feesTotalUsd
// The two amounts are INDEPENDENT — payment is NOT derived from spend.
//
// REVIEW FIX-3 (2026-08-06) · unpaidUsdOverride: authoritative "Nợ chưa trả"
// computed per-row from balanceAmountUsd (CANON §4b). When passed, replaces
// the fallback `max(0, netCost − totalPay)` used by unit tests / legacy
// callers that only aggregate totals. Denominator for unpaidRatioPct stays
// netCostUsd so the ratio meaning is preserved.
export type BudgetTermsInput = {
  totalAdsUsd: number;   // spendTotalUsd + otherCostUsd (CANON §4 · GỘP root[9])
  totalPayUsd: number;   // paymentsTotalUsd — independent source (CANON §4)
  taxUsd: number;
  feeUsd: number;
  // C1 (2026-08-06 · CANON §2) — adjustmentTotalUsd (dấu gốc, thường ÂM).
  // Optional để pre-C1 callers/unit tests không phải sửa; default 0. Có mặt →
  // netCost = totalAds + adjustment + taxFee (đúng CANON §2 gốc).
  adjustmentUsd?: number;
  unpaidUsdOverride?: number;  // CANON §4b · Σ max(0, balanceAmountUsd) per-row
};

export type BudgetTermsOutput = {
  totalAdsUsd: number;
  totalPayUsd: number;
  taxFeeUsd: number;
  // C1 (2026-08-06 · CANON §2) — adjustmentUsd bây giờ được cộng vào netCost
  // (thường ÂM). Phơi ra ngoài output để consumer dashboard hiển thị được nếu
  // muốn breakdown chi tiết. Trước C1 không có → mặc định 0.
  adjustmentUsd: number;
  // CANON §2 · netCost = totalAds + adjustment + taxFee. Nghĩa vụ phải trả kỳ này.
  // Trước C1: thiếu adjustment → netCost lệch đúng bằng adjustment.
  netCostUsd: number;
  // CANON §4 · "Nợ chưa trả" — bản chất trick ngưỡng. Positive = còn nợ
  // Google; 0 = trả đủ hoặc dư. Nguồn: khi có unpaidUsdOverride (fetch-data
  // per-row từ balanceAmountUsd — CANON §4b), dùng override; nếu không, tự
  // tính max(0, netCost − totalPay).
  unpaidUsd: number;
  // CANON §5 (REVIEW FIX-6, 2026-08-06) · Mẫu số cùng hệ với tử số.
  // = 100 × unpaid / (unpaid + totalPay), KHÔNG phải chia cho netCost.
  // Lý do: unpaid là stock (số dư luỹ kế), netCost là flow (chi phí 1 kỳ).
  // Chứng minh không phá ca thường: khi không có nợ mang sang,
  // unpaid + totalPay ≡ netCost ⇒ giá trị pct KHÔNG đổi. Chỉ khác khi có
  // carry-forward — đúng ca mà mẫu netCost cũ hiện 0% (kỳ im lặng) hoặc >100%.
  unpaidRatioPct: number;
  /**
   * @deprecated CANON §4/§7 B6. NGHĨA ĐÃ ĐỔI (REVIEW FIX-1, 2026-08-06):
   * legacy name kept but value now mirrors `unpaidUsd` **positive** — i.e. it
   * reports "Nợ chưa trả" (số DƯƠNG) rather than the old "money saved" sign
   * inversion. New code MUST read `unpaidUsd` directly; UI callers still
   * referencing `optBudgetUsd` will display an unsigned USD amount that reads
   * as owed money, not credit.
   */
  optimizedBudgetUsd: number;
  /**
   * @deprecated CANON §4. NGHĨA ĐÃ ĐỔI (REVIEW FIX-1, 2026-08-06): mirrors
   * `unpaidRatioPct` **positive**. Ring/label consumers therefore fill
   * proportional to owed obligation. New code should read `unpaidRatioPct`.
   */
  budgetEfficiencyPct: number;
};

// CANON §4/§5 · ROI input.
//   commissionEarnedUsd   = hoa hồng KỲ (mọi status) — dùng cho dồn tích
//   commissionReceivedUsd = hoa hồng RECEIVED — dùng cho tiền mặt
//   totalAdsUsd + tax + fee → netCost (mẫu số dồn tích)
//   totalPayUsd            → mẫu số tiền mặt (CANON §5 luật ghép hệ)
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

// ─── Budget / Nợ chưa trả (CANON §4) ──────────────────────────────────

/**
 * Compute "Nợ chưa trả" (unpaid) breakdown.
 *
 * CANON §4:
 *   netCost   = totalAds + tax + fee     (nghĩa vụ phải trả kỳ này)
 *   unpaid    = max(0, netCost − totalPay)  (trick ngưỡng — đã tiêu, chưa charge)
 *   unpaidPct = 100 × unpaid / netCost
 *
 * Independence contract: `totalPay` MUST come from `paymentsTotalUsd`
 * (real settled payments), NEVER derived from `totalAds`. See BILLING_CANON
 * §7 B6 — deriving Pay from Ads makes the old `optimizedBudget` ≡ 0.
 *
 * `optimizedBudgetUsd` and `budgetEfficiencyPct` are kept as deprecated
 * aliases for one release (see BudgetTermsOutput JSDoc).
 */
export function computeBudgetTerms(input: BudgetTermsInput): BudgetTermsOutput {
  const totalAdsUsd = num(input.totalAdsUsd);
  const totalPayUsd = num(input.totalPayUsd);
  const taxFeeUsd = num(input.taxUsd) + num(input.feeUsd);
  // C1 (2026-08-06 · CANON §2) — netCost đủ 4 vế: spend + otherCost đã gộp
  // trong totalAdsUsd (§4), adjustmentTotal (thường ÂM), taxFee. Bỏ adjustment
  // ra thì unpaid ước tính bị đẩy cao hơn thực và ROI dồn tích thấp hơn thực.
  const adjustmentUsd = num(input.adjustmentUsd);
  const netCostUsd = totalAdsUsd + adjustmentUsd + taxFeeUsd;
  // REVIEW FIX-3 · prefer per-row unpaid (CANON §4b). Fallback to netCost−pay
  // when no override provided — keeps legacy unit tests + non-fetch-data
  // callers working with the same shape.
  const unpaidUsd = input.unpaidUsdOverride != null
    ? Math.max(0, num(input.unpaidUsdOverride))
    : Math.max(0, netCostUsd - totalPayUsd);
  // REVIEW FIX-6 (2026-08-06) · CANON §5 luật ghép hệ. Sau FIX-3, `unpaidUsd`
  // là SỐ DƯ luỹ kế (stock) — cộng dồn nợ mọi kỳ trước qua endingBalance —
  // còn `netCostUsd` là chi phí MỘT KỲ (flow). Chia stock ÷ flow là lệch hệ:
  //   kỳ im lặng   → netCost = 0 → pct = 0 trong khi đang nợ (vòng tròn rỗng)
  //   nợ mang sang → pct > 100 → bị clamp về 100, mất nghĩa
  // Mẫu số cùng hệ với tử số: tổng nghĩa vụ gần đây = phần chưa trả + phần đã
  // trả. Đại số: khi không có carry-forward, unpaid + totalPay ≡ netCost ⇒ giá
  // trị pct KHÔNG đổi so với mẫu netCost cũ (nhánh có nợ: cả hai = 100×(nc−pay)/nc;
  // nhánh trả dư: cả hai = 0). Chỉ khác khi có nợ luỹ kế — đúng ca cần vá.
  const unpaidRatioPct = 100 * safeDiv(unpaidUsd, unpaidUsd + totalPayUsd);
  // Legacy aliases — see JSDoc @deprecated. NGHĨA ĐÃ ĐỔI (REVIEW FIX-1):
  // dấu DƯƠNG, mirror unpaid* trực tiếp. Trước đây gán `-unpaid*` khiến ring
  // clamp [0..100] về 0 + số USD hiện âm — im lặng nguy hiểm khi CID đang nợ.
  const optimizedBudgetUsd = unpaidUsd;
  const budgetEfficiencyPct = unpaidRatioPct;
  return {
    totalAdsUsd, totalPayUsd, taxFeeUsd, adjustmentUsd,
    netCostUsd, unpaidUsd, unpaidRatioPct,
    optimizedBudgetUsd, budgetEfficiencyPct,
  };
}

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
