// Analytics Hub · Phase B · Period-diff helpers for BillingSnapshot.
//
// K8a · CANON v2 · D31 (Jason chốt 14/08 · L19) — accrual side dùng netCost
// TRÊN CẢ 2 VẾ, đúng bản chất "Total Ads ≡ NetCost" trong billing details của
// Google Ads.
// K10 · D31 · D83 (Jason chốt 15/08 · L22) — CASH side cũng cùng hệ 2 vế:
// bịt khe hở schema 2026-08-05 (BillingSnapshot thiếu cột payments) khiến
// picker cash phải mượn totalSpendAmountUsd — tái phạm §N6.
// K10-FIX-1 (2026-08-15) — 2 wrapper picker (netCost · payments) gọi thẳng
// `pickLatestBefore` ở `./pick-prev.mjs` (1 thân, khác đúng `read`). Trước
// FIX là 3 bản sao thân vòng lặp — vi phạm RULE-3 ·
// [[feedback_second_copy_always_drifts]]. `pickPrevBaseline` v1 (spend) đã
// xoá vì 0 caller runtime sau K10.
//
// Semantics (bản D31 · sau K10):
//   cashPay_period_usd    = Σ_cids ( curr.paymentsTotalUsd  − prev_bs.paymentsTotalUsd )
//   accrualAds_period_usd = Σ_cids ( curr.netCostUsd        − prev_bs.netCostUsd       )
//   prev_bs = latest BillingSnapshot before or at :from (per CID)
//   Nếu không có prev snapshot → baseline = 0. 🟥 CẤM fallback sang
//   totalSpendAmountUsd cho VẾ NÀO (trộn hệ · tái phạm §N6). D79 (chưa golive):
//   snapshot cũ với netCostUsd/paymentsTotalUsd=NULL coi như "không có mốc",
//   chấp nhận mất lịch sử.
//
// Kept PURE — caller feeds pre-fetched snapshot rows.

import { pickLatestBefore } from './pick-prev.mjs';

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
   * K10 · D31 · D83 (2026-08-15) — cash-side baseline: latest snapshot
   * `paymentsTotalUsd` where capturedAt <= from; null if none. Bịt khe hở
   * schema 2026-08-05 khiến field này phải mượn `totalSpendAmountUsd`
   * (trộn hệ · §N6). Populate qua `pickPrevPaymentsBaseline`.
   * 🟥 CẤM populate bằng `totalSpendAmountUsd` (đối xứng K8a vế accrual).
   *
   * Legacy note: nhánh accrual fallback trong `sumPeriodDiff` (khi caller
   * KHÔNG populate D31 fields) đọc field này — sẽ dùng giá trị cash cho
   * accrual = trộn hệ. Sau K10 mọi caller thật đều d31Active=true nên nhánh
   * fallback là dead code; nếu caller mới xuất hiện phải populate D31.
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
  // D208 · HF-1 (23/08) · grain per-period (netCost diff giữa curr và prev
  // baseline snapshot). Nhãn UI vẫn "Total Ads" (GLOSSARY §1 v2) — tên biến
  // code phân biệt grain.
  netCostAccrualUsd: number;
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
  return { totalPayUsd: totalPay, netCostAccrualUsd: totalAds };
}

/**
 * K8a · D31 · NEW — Choose the latest BillingSnapshot netCostUsd BEFORE OR AT
 * the period start. Dùng cho vế "prev" của accrual (Total Ads ≡ NetCost).
 * Snapshot cũ (netCostUsd=NULL) coi như không có mốc — trả null, caller set
 * `prevAdsNetCostBaselineUsd = null` ⇒ sumPeriodDiff dùng base=0 (D79).
 * 🟥 CẤM fallback sang totalSpendAmountUsd — trộn hệ tái phạm §N6.
 * K10-FIX-1: wrapper mỏng gọi thẳng `pickLatestBefore` (1 thân · RULE-3).
 */
export function pickPrevNetCostBaseline(
  snapshots: readonly { capturedAt: Date; netCostUsd: number | null }[],
  from: Date,
): number | null {
  return pickLatestBefore(snapshots, from, (s) => s.netCostUsd);
}

/**
 * K10 · D31 · D83 · NEW — Choose the latest BillingSnapshot paymentsTotalUsd
 * BEFORE OR AT the period start. Dùng cho vế "prev" của CASH (Total Pay
 * settled). Snapshot cũ (paymentsTotalUsd=NULL, trước 15/08) coi như không có
 * mốc — trả null; caller dùng `?? 0` ⇒ base=0 (D79 chấp nhận mất lịch sử).
 * 🟥 CẤM fallback sang totalSpendAmountUsd — trộn hệ tái phạm §N6 (đối xứng K8a).
 * K10-FIX-1: wrapper mỏng gọi thẳng `pickLatestBefore` (1 thân · RULE-3).
 */
export function pickPrevPaymentsBaseline(
  snapshots: readonly { capturedAt: Date; paymentsTotalUsd: number | null }[],
  from: Date,
): number | null {
  return pickLatestBefore(snapshots, from, (s) => s.paymentsTotalUsd);
}
