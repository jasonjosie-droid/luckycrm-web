// project-cockpit · Phase C bước 10 (2026-08-10) — 6 CÔNG THỨC canonical.
//
// 🟥 File này là `.mjs` (ESM JS) + có `.d.mts` sidecar cho TypeScript. Lý do
// canonical phải là JS: tests/*.test.mjs chạy Node ESM thô, KHÔNG bundle TS
// được. Nếu formulas.ts thì tests phải MIRROR INLINE → drift theo luật
// [[feedback_second_copy_always_drifts]]. Đường tránh: 1 nguồn `.mjs`, cả TS
// (fetch-data.ts) lẫn tests đều import từ đây.
//
// Pure functions, không đọc DB, không đọc cookies. Đầu vào là các số đã cộng
// lại theo `DATA_CONTRACT §4.1`, đầu ra là 6 chỉ số theo `BILLING_CANON §4/§5`.
//
// 🟥 LUẬT GHÉP HỆ (CANON §5): tử/mẫu phải cùng hệ.
//   Accrual = Comm kỳ (mọi status)  ÷ netCost / Total Ads
//   Cash    = Comm nhận (RECEIVED)  ÷ Total Pay
// Ghép chéo là số vô nghĩa (KRW dump phóng đại 7.9× — CANON §5 ví dụ).
//
// 🟥 CHIA 0 → null, KHÔNG Infinity/NaN. Consumer coi null = "không đủ dữ liệu",
// khác với 0 = "có nhưng bằng 0" (CANON §4b "unpaid=0 KHÔNG bằng chưa trả").

// ─── §1 · netCost (BILLING_CANON §2 · 4 vế đủ · Jason C1 06/08) ─────────────

/**
 * netCost = spendTotalUsd + otherCostUsd + adjustmentTotalUsd + feesTotalUsd.
 *
 * 🟥 CANON §2 bất biến: đủ 4 vế. Trước C1 code bỏ `adjustment` → lệch đúng
 * bằng `adjustment` (thường âm ⇒ netCost cao hơn thực + ROI accrual thấp hơn
 * thực). CID 462 kỳ 2025-10: spendTotal=0 nhưng otherCost=39.6tr₫ ⇒ bỏ vế
 * `otherCost` ra là netCost=0, không phải 41.9tr₫.
 */
export function netCost(m) {
  return m.spendTotalUsd + m.otherCostUsd + m.adjustmentTotalUsd + m.feesTotalUsd;
}

// ─── §2 · Total Pay (CANON v2 · D31 · Jason chốt 14/08) ─────────────────────
//
// HF-1 (D210 · 23/08): alias `totalAds()` đã XOÁ. deriveMetrics gọi thẳng
// `netCost(money)` với output key `netCostOfferUsd` (D208 · grain per-offer).
// Nhãn UI vẫn "Total Ads" (GLOSSARY §1 v2) — tách trục tên/label rõ ràng.
// RULE-3 vẫn thoả: 1 thân netCost duy nhất, không chép, không alias thừa.

/**
 * Total Pay = paymentsTotalUsd (đã chuẩn hoá dương ở sync-upsert).
 *
 * 🟥 B6/B15 CANON §7: KHÔNG suy Total Pay từ netCost. Cả 2 độc lập.
 * Trước C1: dòng `totalPayUsd = r.<ads-metric>` ở queryTopProjects là bằng
 * chứng lịch sử của bug này — xoá được khi INV-1 đã cho phép cộng theo ref.
 */
export function totalPay(m) {
  return m.paymentsTotalUsd;
}

// ─── §3 · Total Bonus (CANON §4b · cách A · 3 bằng chứng bộ 4 CID) ──────────

/**
 * Total Bonus = Σ max(0, balanceAmountUsd) CỘNG THEO TỪNG CID (cách A).
 *
 * 🟥 CANON §4b cách A · Jason chốt 06/08 · 3 bằng chứng độc lập:
 *   1. Kỳ im lặng: netCost=pay=0 nhưng balance=109,936₩ ⇒ cách B ra 0 (mất
 *      trắng), cách A ra 109,936 ✅
 *   2. Triệt tiêu chéo: CID-1 nợ +5k, CID-2 dư -5k ⇒ cách B ra 0, cách A 5k
 *   3. Bỏ sót startingBalance: cách A -3,541, cách B -3,283 lệch 258
 *
 * Hàm này CHỈ trả tổng đã cộng — CALLER phải làm cộng max(0,·) theo TỪNG
 * hàng trước khi truyền vào. Nếu caller truyền `Σ balance` thô là cách B,
 * SAI ở 3 tình huống trên. Tài liệu ở đây, guard ở call-site.
 */
export function unpaid(m) {
  return m.unpaidUsd;
}

// ─── §4 · EPC (CANON §4 · MỘT chỉ số duy nhất) ──────────────────────────────

/**
 * EPC = Comm kỳ / Clicks.
 *
 * 🟥 CANON §4: EPC là MỘT chỉ số — không có biến thể theo Ads/Pay vì công
 * thức không chứa chi phí. Cái tách đôi là "biên/click" (§5).
 *
 * Clicks = 0 → null (không đủ dữ liệu, khác 0.0).
 */
export function epc(c, o) {
  if (o.clicks <= 0) return null;
  return c.commAccrualUsd / o.clicks;
}

// ─── §5 · Biên/click × 2 (CANON §4 · Jason chốt 2026-08-06) ─────────────────

/**
 * Biên/click phát sinh = EPC − CPC(netCost) = Comm kỳ/Clicks − netCost/Clicks.
 *
 * Dùng cho QUYẾT ĐỊNH SCALE (câu hỏi: chạy thêm có tăng lãi phát sinh không?).
 * Cùng hệ ACCRUAL: tử số Comm kỳ (mọi status), mẫu netCost (chi phí phát sinh).
 * D210 · HF-1 · gọi thẳng netCost(m), alias totalAds() đã khai tử.
 */
export function marginPerClickAccrual(c, m, o) {
  if (o.clicks <= 0) return null;
  return (c.commAccrualUsd - netCost(m)) / o.clicks;
}

/**
 * Biên/click tiền mặt = EPC − CPC(Pay) = Comm nhận/Clicks − Total Pay/Clicks.
 *
 * Dùng cho QUYẾT ĐỊNH DÒNG TIỀN (câu hỏi: thẻ VCC chịu nổi không?).
 * Cùng hệ CASH: tử Comm nhận (RECEIVED), mẫu Total Pay (tiền THẬT đã trả).
 *
 * 🟥 Ghép chéo `Comm kỳ − Total Pay` = số vô nghĩa (CANON §5).
 */
export function marginPerClickCash(c, m, o) {
  if (o.clicks <= 0) return null;
  return (c.commCashUsd - totalPay(m)) / o.clicks;
}

// ─── §6 · ROI × 2 (CANON §5 · 2 hệ) ─────────────────────────────────────────

/**
 * ROI dồn tích = Comm kỳ / netCost. Hiệu quả thật của kỳ (accrual).
 *
 * netCost ≤ 0 → null. netCost có thể âm khi adjustment overwhelms (rare).
 */
export function roiAccrual(c, m) {
  const nc = netCost(m);
  if (nc <= 0) return null;
  return c.commAccrualUsd / nc;
}

/**
 * ROI tiền mặt = Comm nhận / Total Pay. Hoàn vốn trên tiền thật đã bỏ (cash).
 *
 * 🟥 CANON §5 CẤM chéo: `Comm kỳ / Total Pay` phóng đại 7.9× ở KRW dump.
 */
export function roiCash(c, m) {
  const pay = totalPay(m);
  if (pay <= 0) return null;
  return c.commCashUsd / pay;
}

// ─── §7 · P&L × 2 (CANON §4 · 2 hệ · dùng để chia tiền theo N4) ─────────────

/** Accrual P&L = Comm kỳ − netCost − gatewayFee − opCost. Lãi kỳ phát sinh. */
export function accrualPL(c, m, e) {
  return c.commAccrualUsd - netCost(m) - e.gatewayFeeUsd - e.opCostUsd;
}

/**
 * Cash P&L = Comm nhận − Total Pay − gatewayFee − opCost. Lãi theo tiền thật.
 *
 * 🟥 CANON §5: Dùng để CHIA TIỀN (N4 — chỉ chia tiền đã nhận). Cash P&L có
 * thể dương trong khi Accrual P&L âm khi nợ chưa trả lớn — KHÔNG phải bug,
 * là bản chất trick ngưỡng. Cảnh báo bắt buộc hiển thị cạnh Cash P&L.
 */
export function cashPL(c, m, e) {
  return c.commCashUsd - totalPay(m) - e.gatewayFeeUsd - e.opCostUsd;
}

// ─── §8 · Bundle — 1 hàm gọi ra 11 chỉ số ───────────────────────────────────

/**
 * Kết quả gộp — dùng cho 1 hàng (project hoặc ref). Consumer chỉ đọc field
 * cần thiết; mask MEMBER null những field mà công thức chứa Comm.
 */
export function deriveMetrics(money, comm, ops, exp) {
  return {
    netCostUsd: netCost(money),
    // D208 · HF-1 · grain per-offer (aggregate per-account rồi rollup per-offer
    // ở cockpit path). Nhãn UI vẫn "Total Ads" (GLOSSARY §1 v2).
    netCostOfferUsd: netCost(money),
    totalPayUsd: totalPay(money),
    unpaidUsd: unpaid(money),
    epcUsd: epc(comm, ops),
    marginPerClickAccrualUsd: marginPerClickAccrual(comm, money, ops),
    marginPerClickCashUsd: marginPerClickCash(comm, money, ops),
    roiAccrual: roiAccrual(comm, money),
    roiCash: roiCash(comm, money),
    accrualPLUsd: accrualPL(comm, money, exp),
    cashPLUsd: cashPL(comm, money, exp),
  };
}
