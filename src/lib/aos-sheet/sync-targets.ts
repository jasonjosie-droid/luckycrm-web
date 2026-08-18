// K7c-γ · V1 · MỘT CỬA SYNC KHAI BẰNG DỮ LIỆU (D133b · §0.1e luật 2 · D147)
//
// Bối cảnh (đo tại `5edd972`, verified 5b):
//   - 4 handler CÙNG chữ ký `xHandler(): (ctx: WriteContext) => Promise<void>`
//     (writers/funds.ts:120 · project:339 · commission-a:147 · ads-cost:132).
//   - `writeToSheet` nhận `{ workspaceId, target: string, handler }`
//     (writer.ts:51-66); `target` CHỈ dùng đặt tên khoá lock (writer.ts:104)
//     và nhãn report (writer.ts:94). Không có logic per-target khác.
//   ⇒ Chép `sync-funds/route.ts` ra 3 bản là 4 bản của MỘT thân hàm — 4 chỗ
//     phải sửa mỗi lần đổi gate/format lỗi. LUẬT 6 · RULE-3 · MASTER thu hồi
//     spec cũ "3 route + 3 nút" (ACK γ ngày 18/08).
//
// Bảng khai `SYNC_TARGETS` (server) + `SYNC_TARGET_META` (client-safe) — 1
// NGUỒN cho cả route dynamic lẫn UI. Thêm sheet thứ 5 = thêm MỘT dòng ở
// đây, KHÔNG dựng route mới, KHÔNG gõ nút thứ năm trong tab (§0.1e luật 2 ·
// D133b vế 1).
//
// 🟥 NHÀ CỦA BẢNG: file RIÊNG. `writers/*` đã import `preflight`, nhét
// bảng vào `preflight.ts` là vòng import.
//
// 🟥 CẤM dựng "sổ đăng ký route trung tâm" thứ tư (§0.1e YAGNI): bảng này
// khai MỤC TIÊU GHI (sheet nào), không khai đường dẫn.

import type { WriteContext, WriteHandler } from './writer';
import { fundsHandler } from './writers/funds';
import { projectHandler } from './writers/project';
import { commissionAHandler } from './writers/commission-a';
import { adsCostHandler } from './writers/ads-cost';
import {
  ensureFundsMonthRows,
  collectMonthsFromAdsCostPeriods,
} from './ensure-funds-months';

export type SyncTargetKey = 'Funds' | 'Project' | 'CommissionA' | 'AdsCost';

export type SyncTargetMeta = {
  key: SyncTargetKey;
  label: string;
  description: string;
};

// ── CLIENT-SAFE META ────────────────────────────────────────────────────
// Chỉ chuỗi — server component page.tsx đọc và pass xuống client tab. Bảng
// dữ liệu, không import handler ⇒ webpack không bundle prisma cho client.
//
// 🟥 Danh sách này PHẢI khớp `SYNC_TARGETS` bên dưới (cùng KHOÁ, cùng THỨ
// TỰ) — guard (h) kiểm tổng-vs-tổng. Sai lệch = một trong hai sai; sổ đăng
// ký thứ hai luôn drift (LUẬT MẸ).
export const SYNC_TARGET_META: readonly SyncTargetMeta[] = [
  {
    key: 'Funds',
    label: 'Sync Funds',
    description:
      'Ghi CampaignTopup → nhật ký Funds!A:K + tự đảm bảo dòng tháng M:O (V5 · D135g)',
  },
  {
    key: 'Project',
    label: 'Sync Project',
    description:
      'Ghi AffiliateOffer → hồ sơ Project!B..AA + AI (STT skip-child · dòng con dưới họ · D132b · D134e)',
  },
  {
    key: 'CommissionA',
    label: 'Sync Commission (khối A)',
    description:
      'Ghi CommissionEntry RECEIVED → THEO DÕI HOA HỒNG DỰ ÁN gộp theo offerCode × Tháng (D137b)',
  },
  {
    key: 'AdsCost',
    label: 'Sync Ads Cost',
    description:
      'Ghi AccountStatementPeriod → CHI TIÊU ADS · Pay ròng · Bonus ở ngày cuối kỳ Ngưỡng · V5 tự ensure dòng tháng Funds!M trước (D147 · chống D142 lần thứ tư)',
  },
] as const;

// ── SERVER HANDLER MAP ──────────────────────────────────────────────────
// AdsCost dùng composite handler: chạy `ensureFundsMonthRows` TRƯỚC khi gọi
// `adsCostHandler` để tránh D142 lần thứ tư — cột rate H/I của Ads Cost
// đọc bảng tháng `Funds!M/N/O`; tháng thiếu ⇒ FILTER rỗng ⇒ Total = 0 âm
// thầm (D147b · đo AffiliateOS.xlsx).
//
// Composite dựng ở đây (spec file), KHÔNG sửa `writers/ads-cost.ts` — β đã
// ship (prompt γ CẤM sửa writers/*, ngoại lệ CHỈ cho writers/funds.ts).
function adsCostCompositeHandler(): WriteHandler {
  const inner = adsCostHandler();
  return async (ctx: WriteContext): Promise<void> => {
    const months = await collectMonthsFromAdsCostPeriods(ctx.workspaceId);
    if (months.size > 0) {
      await ensureFundsMonthRows(ctx.sheets, ctx.spreadsheetId, months, ctx.report);
    }
    await inner(ctx);
  };
}

export const SYNC_TARGETS: Record<SyncTargetKey, () => WriteHandler> = {
  Funds: fundsHandler,
  Project: projectHandler,
  CommissionA: commissionAHandler,
  AdsCost: adsCostCompositeHandler,
};
