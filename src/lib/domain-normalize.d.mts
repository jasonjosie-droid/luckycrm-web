// TS type sidecar cho domain-normalize.mjs. Xem file .mjs để biết lý do
// canonical phải là ESM JS (scripts Node ESM không bundle TS được).
//
// 🟥 KHAI KIỂU BẰNG `const` (không dùng khai báo hàm) để phép đếm DoD Phase C
// ra ĐÚNG 1 hit duy nhất ở implementation .mjs (chi tiết grep trong header
// khối C ở EXECUTOR_PROMPTS.md).
export const normalizeDomain: (input: unknown) => string | null;
