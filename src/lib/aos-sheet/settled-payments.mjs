// K7c-β · V4 · LIB LỌC SETTLED PAYMENT — hợp đồng của parser LPP (D139d · D141d)
//   K7c-β-FIX-1-REV · D143c: thêm `payAmountOf` + `sumSettledPaymentsNet` cho
//   Pay = gross − hoàn. Convert từ .ts sang .mjs + .d.mts (luật 8d) để test
//   hành vi `tests/kt-k7c-beta-settled-net.test.mjs` chạy trực tiếp.
//
// 🟥 SOI GƯƠNG `lucky-player-ext/src/lib/parsers/transactions-details.js`:
//   const paymentTypes = new Set(['Threshold charge', 'Monthly charge',
//     'Manual payment', 'Automatic payment', 'Payment']);
//   const lastPayment = transactions.find((t) =>
//     t.success && t.amount != null && Number(t.amount) < 0 && paymentTypes.has(t.type)
//   );
//
// Luật lọc này VIẾT MỘT CHỖ · CẤM rải điều kiện khắp nơi (V4 prompt).
// Bất kỳ writer/reader nào cần "settled payment transactions" từ
// `AccountStatementPeriod.transactions` PHẢI import từ đây, không tự viết lại.
//
// Đính chính D141(d) · máy dò loại TK — parser đã confirm ở version 0.9.0:
//   `Monthly charge` ⇒ `Invoice` (KHÔNG `TKCN` — sau §ACCTYPE-2AXIS · D257
//   gộp `Thường`+`Ngưỡng` thành `TKCN`; comment cũ nói không phải "Thường")
//   `Threshold charge`/`Automatic payment` ⇒ ứng viên trục 'Ngưỡng' (D260 — trục
//     Trách nhiệm thanh toán ở CỘT TÀI KHOẢN, không phải giá trị Loại TK).
//   `Manual payment` mixed.
//
// Luật 8e OK: 0 `settled-payments.ts` cùng thư mục (đã xoá khi convert). LKCRM
// tắt output:'standalone' 06/08 nên landmine không áp cho LKCRM.

// Danh sách type payment settled — nếu LPP parser thay đổi, đây là ĐIỂM DUY
// NHẤT cần cập nhật (LKCRM side). Guard V5 nhóm (v) sẽ assert V4 writer thực
// sự import + tham chiếu tập này (E20 — 0 delta không chứng minh có dùng).
export const SETTLED_PAYMENT_TYPES = [
  'Threshold charge',
  'Monthly charge',
  'Manual payment',
  'Automatic payment',
  'Payment',
];

/**
 * Lọc "settled payment": success=true · amount<0 · type ∈ SETTLED_PAYMENT_TYPES.
 *
 * Trả về mảng con của input, KHÔNG mutate.
 *
 * `amount < 0` chỉ ra payment gốc (Google raw dấu âm cho charge). `Payment
 * refunded:` với `amount > 0` bị loại — refund tracked qua `refunded=true` trên
 * payment gốc, không phải là settled payment mới.
 */
export function filterSettledPayments(transactions) {
  if (!Array.isArray(transactions)) return [];
  const set = new Set(SETTLED_PAYMENT_TYPES);
  const out = [];
  for (const t of transactions) {
    if (!t || typeof t !== 'object') continue;
    if (t.success !== true) continue;
    if (t.amount == null) continue;
    const amt = Number(t.amount);
    if (!Number.isFinite(amt) || amt >= 0) continue;
    if (!t.type || !set.has(t.type)) continue;
    out.push(t);
  }
  return out;
}

/**
 * Đo tuyệt đối |amount| tổng của các settled payments (KHÔNG trừ refund).
 *
 * Bằng chứng khớp parser LPP v0.9.0 `paymentsGross` (`Σ|amount|` tx payment âm).
 * 🟥 CẤM DÙNG cho vế trừ của Bonus (D143c) — Bonus dùng NET, không GROSS.
 * Giữ hàm này cho các use-case khác (VD tổng gross info) — hiện Ads Cost writer
 * KHÔNG cần.
 */
export function sumSettledPaymentsAbs(transactions) {
  let total = 0;
  for (const t of transactions) {
    const amt = t.amount != null ? Math.abs(Number(t.amount)) : 0;
    if (Number.isFinite(amt)) total += amt;
  }
  return total;
}

/**
 * K7c-β-FIX-1-REV · D143c · TÍNH `Pay` PER-TRANSACTION = gross − hoàn.
 *
 * UI LKCRM đã tách 3 số: **ĐÃ TRẢ (GROSS)** ↔ **ĐÃ HOÀN** ↔ **THỰC TRẢ
 * (RÒNG)**, và ghi rõ `Total Pay = gross − hoàn`. Writer Ads Cost phải dùng
 * ĐÚNG con số THỰC TRẢ ở cột Pay (F) — không phải gross.
 *
 * LPP parser v0.9.0 refund matching: nếu payment gốc có refund (payment
 * "Payment refunded: …" ghép qua mã cuối text) ⇒ set `refunded=true` +
 * `refundedAmount=|refund.amount|` trên payment gốc.
 *
 * pay = |amount| − refundedAmount (refundedAmount undefined ⇒ = 0)
 *
 * Trả 0 nếu amount invalid (defensive, không throw — writer skip dòng).
 * Trả 0 nếu refund > gross (bất thường — CẤM âm).
 */
export function payAmountOf(tx) {
  const gross = tx.amount != null ? Math.abs(Number(tx.amount)) : 0;
  const refunded = tx.refundedAmount != null ? Number(tx.refundedAmount) : 0;
  if (!Number.isFinite(gross) || !Number.isFinite(refunded)) return 0;
  const net = gross - refunded;
  return net > 0 ? net : 0;
}

/**
 * Tổng "Pay" cho một tập settled payments = Σ payAmountOf(tx).
 *
 * 🟥 ĐÂY LÀ NGUỒN DUY NHẤT cho vế trừ khi tính `Bonus = Total Ads − Total Pay`
 * (D143c · LUẬT MẸ · MỘT NGUỒN). CẤM writer đọc `AccountStatementPeriod.paymentsGross`
 * để trừ — vì `paymentsGross` từ DB **không trừ refund** (parser LPP v0.9.0
 * `paymentsGrossAcc = Σ|amount|` chỉ cộng, `paymentsRefundedAcc` cộng riêng).
 * Trừ `paymentsGross` = trừ **gross**, không phải `gross − hoàn` = trừ nhầm số.
 */
export function sumSettledPaymentsNet(transactions) {
  let total = 0;
  for (const t of transactions) {
    total += payAmountOf(t);
  }
  return total;
}
