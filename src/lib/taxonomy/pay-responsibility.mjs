// §ACCTYPE-2AXIS · D260 · V3 — bảng mã ĐÓNG cho trục Trách nhiệm thanh toán.
//
// GLOSSARY §1: Trách nhiệm thanh toán = đúng hai giá trị 'Ngưỡng' | 'Thanh Toán Đầy Đủ'.
// Đây KHÁC với Loại TK vốn là danh sách MỞ (Taxonomy kind='ACCOUNT_TYPE' · D90).
// Đừng lẫn hai bộ mã — hai bộ không chung chữ nào (D257).
//
// Nhà: `src/lib/taxonomy/` (ARCH §5 · cùng khuôn `order-math.mjs`, `catalog-rules.mjs`).
// KHÔNG có helper tra Taxonomy — trục sống ở `GoogleAdsAccount.payResponsibility`,
// caller đọc thẳng cột (D260 GUARD · V4).
//
// Sidecar `.d.mts` giữ type `PayResponsibility` + chữ ký `isPayResponsibility`.
// BẪY 8e (ARCH §5): CẤM tạo `pay-responsibility.ts` cùng dir — webpack phân giải
// `./pay-responsibility` khác `tsc`, xanh build vỡ runtime.

export const PAY_RESPONSIBILITIES = Object.freeze(['Ngưỡng', 'Thanh Toán Đầy Đủ']);

/**
 * Kiểm giá trị có thuộc bảng mã Trách nhiệm thanh toán hay không.
 * Dùng ở API cửa ghi (route bulk assign accounts, V5) để từ chối input lạ trước Prisma.
 * @param {unknown} x
 * @returns {boolean}
 */
export function isPayResponsibility(x) {
  return typeof x === 'string' && PAY_RESPONSIBILITIES.includes(x);
}
