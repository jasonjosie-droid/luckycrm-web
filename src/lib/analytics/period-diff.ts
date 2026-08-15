// Analytics Hub · Phase B · Period-diff helpers for BillingSnapshot.
//
// K8a · CANON v2 · D31 (Jason chốt 14/08 · L19) — accrual side dùng netCost
// TRÊN CẢ 2 VẾ, đúng bản chất "Total Ads ≡ NetCost" trong billing details của
// Google Ads.
//
// Semantics (bản D31):
//   cashPay_period_usd    = Σ_cids ( curr.paymentsTotalUsd  − prev_bs.totalSpendAmountUsd )
//   accrualAds_period_usd = Σ_cids ( curr.netCostUsd        − prev_bs.netCostUsd          )
//   prev_bs = latest BillingSnapshot before or at :from (per CID)
//   Nếu không có prev snapshot netCost → baseline = 0. 🟥 CẤM fallback sang
//   totalSpendAmountUsd (trộn hệ · tái phạm §N6). D79 (chưa golive): snapshot
//   cũ với netCostUsd=NULL coi như "không có mốc", chấp nhận mất lịch sử.
//
// Bridge tương thích: callers cũ tiếp tục dùng `currAdsUsd` (=spendTotalUsd)
// + `prevBaselineUsd` (=totalSpendAmountUsd) → sumPeriodDiff giữ nguyên phép
// trừ cũ. Callers migrate D31 bằng cách populate 2 field mới
// `currAdsNetCostUsd` + `prevAdsNetCostBaselineUsd` — khi cả 2 có mặt,
// sumPeriodDiff dùng đường netCost 2 vế cùng hệ. Migration consumer → K8b.
//
// Cash side vẫn dùng totalSpendAmountUsd làm mốc (schema gap gốc từ Option A
// 2026-08-05 — không thuộc K8a scope).
//
// Kept PURE — caller feeds pre-fetched snapshot rows.

export type PeriodDiffAccount = {
  accountId: number;
  /** Current lifetime cash-side value — from ga.paymentsTotalUsd */
  currCashUsd: number;
  /**
   * LEGACY (pre-D31): Current lifetime accrual-side value from ga.spendTotalUsd.
   * Kept for backward-compat cho consumers chưa migrate. Callers D31 nên set
   * `currAdsNetCostUsd` thay vì field này.
   */
  currAdsUsd: number;
  /**
   * Latest snapshot totalSpendAmountUsd where capturedAt <= from; null if none.
   * Cash-side baseline (schema-gap · noted feature-debt 2026-08-05).
   * Cũng là fallback vế "prev" cho accrual của callers legacy chưa populate
   * `prevAdsNetCostBaselineUsd`.
   */
  prevBaselineUsd: number | null;
  /**
   * K8a · D31 · NEW — vế "curr" accrual dùng ga.netCostUsd (Total Ads ≡ NetCost).
   * Khi cả `currAdsNetCostUsd` VÀ `prevAdsNetCostBaselineUsd` được set,
   * sumPeriodDiff dùng đường D31 (cùng hệ 2 vế). Ưu tiên hơn `currAdsUsd`.
   */
  currAdsNetCostUsd?: number;
  /**
   * K8a · D31 · NEW — vế "prev" accrual dùng bs.netCostUsd. NULL = không có
   * mốc D31 (snapshot cũ hoặc chưa từng sync có netCost) ⇒ sumPeriodDiff
   * fallback về nhánh legacy (không phải trộn hệ với vế curr netCost đâu —
   * chỉ khi caller đã set cả 2 field D31 thì D31 mới active).
   */
  prevAdsNetCostBaselineUsd?: number | null;
};

export type PeriodDiffResult = {
  totalPayUsd: number;
  totalAdsUsd: number;
};

/**
 * Sum period diffs across visible accounts.
 * Negative per-CID diff (curr < prev — e.g. refund/adjustment) is clamped to 0
 * at the aggregate level so the total-pay/total-ads figures stay ≥ 0.
 *
 * K8a · D31 · Accrual pathway: khi caller đã populate cả `currAdsNetCostUsd`
 * VÀ `prevAdsNetCostBaselineUsd` thì dùng đường netCost−netCost (cùng hệ 2 vế).
 * Snapshot cũ có netCostUsd=NULL ⇒ prev bằng 0, KHÔNG fallback sang
 * totalSpendAmountUsd (fallback = trộn hệ · §N6 · tái phạm).
 */
export function sumPeriodDiff(rows: readonly PeriodDiffAccount[]): PeriodDiffResult {
  let totalPay = 0;
  let totalAds = 0;
  for (const r of rows) {
    const cashBase = r.prevBaselineUsd ?? 0;
    const payDiff = r.currCashUsd - cashBase;
    // K8a · D31 · nếu caller đã cấp cả 2 field netCost ⇒ đi đường cùng hệ.
    // KHÔNG fallback vế prev sang totalSpendAmountUsd (§N6 luật ghép hệ) —
    // vế prev NULL ⇒ base=0 chấp nhận mất lịch sử (D79 · chưa golive).
    const d31Active = r.currAdsNetCostUsd !== undefined
                    && r.prevAdsNetCostBaselineUsd !== undefined;
    const adsCurr = d31Active ? r.currAdsNetCostUsd! : r.currAdsUsd;
    const adsBase = d31Active
      ? (r.prevAdsNetCostBaselineUsd ?? 0)
      : (r.prevBaselineUsd ?? 0);
    const adsDiff = adsCurr - adsBase;
    if (Number.isFinite(payDiff) && payDiff > 0) totalPay += payDiff;
    if (Number.isFinite(adsDiff) && adsDiff > 0) totalAds += adsDiff;
  }
  return { totalPayUsd: totalPay, totalAdsUsd: totalAds };
}

/**
 * Choose the latest BillingSnapshot BEFORE OR AT the period start.
 * Snapshots ordered by capturedAt DESC — first hit wins.
 * LEGACY: reads `totalSpendAmountUsd` (cash-side + accrual-legacy baseline).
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

/**
 * K8a · D31 · NEW — Choose the latest BillingSnapshot netCostUsd BEFORE OR AT
 * the period start. Dùng cho vế "prev" của accrual (Total Ads ≡ NetCost).
 * Snapshot cũ (netCostUsd=NULL) coi như không có mốc — trả null, caller set
 * `prevAdsNetCostBaselineUsd = null` ⇒ sumPeriodDiff dùng base=0 (D79).
 * 🟥 CẤM fallback sang totalSpendAmountUsd — trộn hệ tái phạm §N6.
 */
export function pickPrevNetCostBaseline(
  snapshots: readonly { capturedAt: Date; netCostUsd: number | null }[],
  from: Date,
): number | null {
  const fromMs = from.getTime();
  let best: number | null = null;
  let bestT = -Infinity;
  for (const s of snapshots) {
    const t = s.capturedAt.getTime();
    if (t <= fromMs && t > bestT && s.netCostUsd != null) {
      bestT = t;
      best = s.netCostUsd;
    }
  }
  return best;
}
