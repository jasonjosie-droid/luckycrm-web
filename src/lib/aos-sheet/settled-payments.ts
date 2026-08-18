// K7c-β · V4 · LIB LỌC SETTLED PAYMENT — hợp đồng của parser LPP (D139d · D141d)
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
//   `Monthly charge` ⇒ `Invoice` (KHÔNG `Thường`) — 2 tài khoản CID 217, 854.
//   `Threshold charge`/`Automatic payment` ⇒ Ngưỡng ứng viên.
//   `Manual payment` mixed.

// Danh sách type payment settled — nếu LPP parser thay đổi, đây là ĐIỂM DUY
// NHẤT cần cập nhật (LKCRM side). Guard V5 nhóm (v) sẽ assert V4 writer thực
// sự import + tham chiếu tập này (E20 — 0 delta không chứng minh có dùng).
export const SETTLED_PAYMENT_TYPES: readonly string[] = [
  'Threshold charge',
  'Monthly charge',
  'Manual payment',
  'Automatic payment',
  'Payment',
] as const;

export type LppTransaction = {
  text?: string;
  amount?: number | null;
  date?: string | null;         // 'YYYY-MM-DD'
  type?: string | null;
  success?: boolean;
  refunded?: boolean;
  refundedAmount?: number;
};

/**
 * Lọc "settled payment": success=true · amount<0 · type ∈ SETTLED_PAYMENT_TYPES.
 *
 * Trả về mảng con của input, KHÔNG mutate.
 *
 * `amount < 0` chỉ ra payment gốc (Google raw dấu âm cho charge). `Payment
 * refunded:` với `amount > 0` bị loại — refund tracked qua `refunded=true` trên
 * payment gốc, không phải là settled payment mới.
 */
export function filterSettledPayments(
  transactions: unknown,
): LppTransaction[] {
  if (!Array.isArray(transactions)) return [];
  const set = new Set(SETTLED_PAYMENT_TYPES);
  const out: LppTransaction[] = [];
  for (const t of transactions) {
    if (!t || typeof t !== 'object') continue;
    const tx = t as LppTransaction;
    if (tx.success !== true) continue;
    if (tx.amount == null) continue;
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt >= 0) continue;
    if (!tx.type || !set.has(tx.type)) continue;
    out.push(tx);
  }
  return out;
}

/**
 * Đo tuyệt đối |amount| tổng của các settled payments (KHÔNG trừ refund).
 *
 * Bằng chứng khớp parser LPP v0.9.0 `paymentsGross` (`Σ|amount|` tx payment âm).
 * Không dùng `paymentsGross` từ DB trực tiếp vì writer cần đo TỪNG NGÀY, không
 * per-period aggregate.
 */
export function sumSettledPaymentsAbs(transactions: LppTransaction[]): number {
  let total = 0;
  for (const t of transactions) {
    const amt = t.amount != null ? Math.abs(Number(t.amount)) : 0;
    if (Number.isFinite(amt)) total += amt;
  }
  return total;
}
