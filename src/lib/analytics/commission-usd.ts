// project-cockpit khối R · R1 (2026-08-10) — module CHUNG commission → USD.
//
// 🟥 VÌ SAO TỒN TẠI: trước R1, `commissionRowUsd` là hàm inline trong
// `src/lib/dashboard/fetch-data.ts`. `rollup.ts` cần cùng luật để cộng
// `DailyRollupByOffer.commissionUsd` (mắt 4 đường ống rollup — hiện = 0). Nếu
// chép thân hàm sang rollup.ts là đúng lúc [[second-copy-always-drifts]] xuất
// hiện: lần sửa đầu tiên bên dashboard (ví dụ khi thêm cột tỷ giá) sẽ khiến
// rollup drift âm thầm, W8 và W11 lệch mà không ai kêu. ⇒ tách helper, cả hai
// bên IMPORT. Tiền lệ trong repo: `dashboard/formulas.mjs`, `domain-normalize.ts`.
//
// 🟥 GAP CANONICAL: `CommissionEntry` không có cột tỷ giá per-row (chỉ có
// `currency` + `grossAmount`). Row non-USD default về 0 khi quy đổi — con số
// vẫn "trung thực với dữ liệu có" nhưng thiếu vế non-USD. Doc gap này đã ghi
// trong ship report [[project-billings-usd-shipped-2026-08-02]]; xử ở L-5.
//
// Trạng thái (§4 BILLING_CANON, Jason chốt 2026-08-06 phương án B):
//   Cash system  · "Hoa hồng đã nhận" = status = 'RECEIVED'
//   Accrual sys  · "Hoa hồng kỳ"      = PENDING + APPROVED + RECEIVED
//   DECLINED     · không đếm ở CẢ HAI cột
// Unknown status default về RECEIVED (khớp schema default) — xem `earned-month.ts`.

import { num, type Numeric } from '../format';
import { isReceivedStatus, isPendingLikeStatus } from './earned-month';

// Row interface tối thiểu — cả rollup lẫn dashboard queries đều đủ trường này.
// Không đòi status ở base — commissionRowUsd (không status filter) vẫn gọi được.
export type CommissionUsdRow = {
  currency: string;
  grossAmount: unknown;
};

export type CommissionUsdStatusRow = CommissionUsdRow & {
  status?: string | null;
};

// Cộng thẳng khi currency=USD. Non-USD default 0 (gap: không có tỷ giá per-row).
// grossAmount typed unknown ở row interface (Prisma Decimal đi vào tuỳ query) —
// num() chấp nhận Numeric, cast tại ranh giới helper (an toàn: num tự guard NaN).
export function commissionRowUsd(r: CommissionUsdRow): number {
  if ((r.currency || '').toUpperCase() === 'USD') return num(r.grossAmount as Numeric);
  return 0;
}

// N4 Cash · CHỈ RECEIVED. W11 top-projects + W8 monthly PL cột "Lãi (đã nhận)".
export function commissionRowUsdReceived(r: CommissionUsdStatusRow): number {
  return isReceivedStatus(r) ? commissionRowUsd(r) : 0;
}

// N4 Accrual · PENDING + APPROVED + RECEIVED. Cột "Lãi (gồm dự kiến)".
export function commissionRowUsdPending(r: CommissionUsdStatusRow): number {
  return isPendingLikeStatus(r) ? commissionRowUsd(r) : 0;
}
