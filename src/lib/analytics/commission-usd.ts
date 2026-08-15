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
// 🟥 K3b · V5 (2026-08-15 · D84 · D86 · D87 · MASTER duyệt Q1-Q5 · §K3b-V5):
// GAP `non-USD = 0` được ĐÓNG. Row non-USD đã bán ⇒ quy về USD qua saleRateMap
// (rate ₫/USD của tháng, suy từ chính các lần bán USD · Q2 CẤM gộp USDT/USDC).
// Fallback vô hạn CÓ đánh dấu nguồn (Q1 KÈM · số suy từ rate tháng khác PHÂN BIỆT
// được với số suy từ rate tháng đó · marker `sold-fallback` + `fallbackMonth`).
// Non-USD chưa bán ⇒ null · `unsold-non-usd` — không quy VNĐ, không quy USD (D84 H1).
// Không có rate USD tháng nào (kể cả fallback) ⇒ null · `no-rate` — cấm bịa.
// 6 consumer đã bơm ctx: revenue-expense/page · dashboard/fetch-data · rollup · team/leaderboard.
//
// Trạng thái (§4 BILLING_CANON, Jason chốt 2026-08-06 phương án B):
//   Cash system  · "Hoa hồng đã nhận" = status = 'RECEIVED'
//   Accrual sys  · "Hoa hồng kỳ"      = PENDING + APPROVED + RECEIVED
//   DECLINED     · không đếm ở CẢ HAI cột
// Unknown status default về RECEIVED (khớp schema default) — xem `earned-month.ts`.

import { num, type Numeric } from '../format';
import { isReceivedStatus, isPendingLikeStatus } from './earned-month';
import { rowUsd } from './commission-usd-context-math.mjs';
import type { CommissionUsdCtx, CommissionRowForUsd, RowUsdReason } from './commission-usd-context-math.d.mts';

export type { CommissionUsdCtx } from './commission-usd-context-math.d.mts';

// Row interface tối thiểu — cả rollup lẫn dashboard queries đều đủ trường này.
// Không đòi status ở base — commissionRowUsd (không status filter) vẫn gọi được.
// K3b V5 · currencyId/saleRateVnd/soldAt REQUIRED cho ctx-path; base fallback
// (không ctx) vẫn dùng currency string cho backward-compat với 3 chỗ writer chưa bơm.
export type CommissionUsdRow = {
  currency: string;
  grossAmount: unknown;
  // K3b V5 · trường mới — có ⇒ dùng ctx-path (quy được non-USD); không ⇒ fallback USD-native only.
  currencyId?: number | null;
  saleRateVnd?: unknown;
  soldAt?: Date | string | null;
};

export type CommissionUsdStatusRow = CommissionUsdRow & {
  status?: string | null;
};

// K3b V5 · Path CÓ CTX — non-USD quy được qua saleRateMap. Trả object có lý do +
// fallbackMonth (Q1 KÈM · phân biệt rate own-month vs fallback).
export function commissionRowUsdWithCtx(
  r: CommissionUsdRow,
  ctx: CommissionUsdCtx,
): { usd: number; reason: RowUsdReason; fallbackMonth?: string } {
  const row: CommissionRowForUsd = {
    currencyId: r.currencyId ?? null,
    grossAmount: num(r.grossAmount as Numeric),
    saleRateVnd: r.saleRateVnd == null ? null : num(r.saleRateVnd as Numeric),
    soldAt: r.soldAt ?? null,
  };
  const res = rowUsd(row, ctx);
  // Tổng cộng caller chỉ cần number — null ⇒ 0 (không đếm), reason phơi ra để log/counter.
  return { usd: res.usd ?? 0, reason: res.reason, fallbackMonth: res.fallbackMonth };
}

// K3b V5 · Backward-compat — non-USD default 0 KHI KHÔNG CÓ ctx (path cũ).
// Consumer mới BẮT BUỘC dùng ctx-path để không rớt dòng non-USD; path này chỉ dành cho
// chỗ chưa migrate (không có nữa sau V5 · scan trong guard).
export function commissionRowUsd(r: CommissionUsdRow): number {
  if ((r.currency || '').toUpperCase() === 'USD') return num(r.grossAmount as Numeric);
  return 0;
}

// N4 Cash · CHỈ RECEIVED. W11 top-projects + W8 monthly PL cột "Lãi (đã nhận)".
// K3b V5 · Path CÓ CTX: quy non-USD chuẩn qua saleRateMap.
export function commissionRowUsdReceivedWithCtx(
  r: CommissionUsdStatusRow,
  ctx: CommissionUsdCtx,
): number {
  return isReceivedStatus(r) ? commissionRowUsdWithCtx(r, ctx).usd : 0;
}
// Backward-compat (không ctx).
export function commissionRowUsdReceived(r: CommissionUsdStatusRow): number {
  return isReceivedStatus(r) ? commissionRowUsd(r) : 0;
}

// N4 Accrual · PENDING + APPROVED + RECEIVED. Cột "Lãi (gồm dự kiến)".
export function commissionRowUsdPendingWithCtx(
  r: CommissionUsdStatusRow,
  ctx: CommissionUsdCtx,
): number {
  return isPendingLikeStatus(r) ? commissionRowUsdWithCtx(r, ctx).usd : 0;
}
export function commissionRowUsdPending(r: CommissionUsdStatusRow): number {
  return isPendingLikeStatus(r) ? commissionRowUsd(r) : 0;
}
