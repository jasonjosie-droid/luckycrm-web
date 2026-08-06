// money-backlog · M3 (2026-08-07) — phân loại thuế/phí từ nhãn Google Ads.
// Nguồn dữ liệu: `feesBreakdown[]` do parser LPP (transactions-details.js) trích
// từ root[14] của TransactionsDetailsService/GetDetails. Ba nhãn thật đã gặp:
//   VAT · France Regulatory Operating Cost · UK DST Fee
// (dump KRW 2026-07-29 CID 7007082921).
//
// PLAN §3-M3 · CANON §7 D8:
//   VAT · GST · IVA · Sales Tax · Consumption Tax · DST → TAX (thuế nhà nước)
//   France Regulatory · Platform Fee · <phần còn lại>   → FEE (chi phí vận hành)
//
// 🟥 'UK DST Fee' PHẢI ra TAX dù có hậu tố `Fee`:
//   Digital Services Tax (nghĩa vụ pháp lý Anh). Google gắn `Fee` gây hiểu nhầm.
//   Regex bắt token DST đứng riêng (word boundary), không dựa vào hậu tố.
//
// 🟥 KHÔNG hardcode tỷ lệ % (B5): VN VAT 8% vs KR VAT 10% khác nhau. Luôn đọc
//   `amount` gốc từ feesBreakdown, chỉ dùng classifyFee để phân loại thuê nhóm.

export const TAX_RE = /\b(VAT|GST|IVA|DST|Sales Tax|Consumption Tax|Tax)\b/i;

export type FeeClass = 'TAX' | 'FEE';

/**
 * Phân loại một nhãn phí thành TAX hoặc FEE.
 * Nhãn null/rỗng/không phải chuỗi → FEE (không throw — sync phải chạy tiếp).
 * Kèm log SyncLog warning khi gặp nhãn không nằm trong bảng D8 để đội rà tay.
 */
export function classifyFee(label: string | null | undefined): FeeClass {
  if (label == null || typeof label !== 'string' || label.trim() === '') return 'FEE';
  return TAX_RE.test(label) ? 'TAX' : 'FEE';
}

/**
 * Nhãn nằm trong "bảng D8" đã biết (3 nhãn thật + các keyword thuế phổ biến).
 * Nhãn ngoài → SyncLog warning để đội rà. Không dùng để phân loại — chỉ cờ.
 */
const KNOWN_LABEL_RE = /\b(VAT|GST|IVA|DST|Sales Tax|Consumption Tax|Tax|France Regulatory Operating Cost|UK DST Fee|Platform Fee)\b/i;

export function isKnownLabel(label: string | null | undefined): boolean {
  if (label == null || typeof label !== 'string' || label.trim() === '') return true;
  return KNOWN_LABEL_RE.test(label);
}
