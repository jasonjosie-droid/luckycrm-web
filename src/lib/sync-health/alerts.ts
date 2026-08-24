// §HF-SYNC-SILENT · V5 · CHUÔNG SỰ MÙ (D245).
//
// Nguồn đọc SyncLog cho `DataHealthBanner`. Miền mới `sync-health` — nhà
// chung theo ARCH §5 (`src/lib/<miền>/`). CHỈ ĐỌC — luồng ghi SyncLog nằm
// ở `sync-upsert.ts` (nhánh va chạm CID) + `app/api/lpp/sync/route.ts`
// (route level, RULE-0 KHÔNG đụng); khối này không thêm cửa ghi nào.
//
// Danh sách source ĐÓNG (4 giá trị, §HF-ALERT-DROP +1):
//   · 'lpp-opaque-revoked-token' — token đã bị thu hồi (route.ts:33)
//   · 'lpp-opaque-invalid-token' — token sai/giả (route.ts:33)
//   · 'lpp-cid-collision-opaque' — dòng tổng envelope opaque
//                                   (sync-upsert.ts, V2 của §HF-SYNC-SILENT)
//   · 'alert-engine-throw'        — `evaluateAccount` ném SAU khi item đã
//                                   được lưu; cảnh báo của kỳ đó KHÔNG
//                                   được tạo, dấu vết duy nhất trước
//                                   §HF-ALERT-DROP là một chuỗi trong
//                                   `errors[]` phiên opaque không đọc.
//                                   (sync-upsert.ts, V1 của §HF-ALERT-DROP)
//
// 🟥 'lpp-opaque-no-token' KHÔNG nằm trong bộ — đó là kênh stealth SYSTEM
// chạy đúng thiết kế (D243 · GLOSSARY §5). Đưa vào = ARCH §2.4 cảnh báo
// "kênh kêu oan → hết ai nghe khi kêu thật".
//
// Truy vấn có mốc thời gian (24h) + `take` biên trên (D211: truy vấn
// không xác định = không biên). `take` là phòng vệ, không phải giới hạn
// hiển thị — rows > cap ⇒ chuông vẫn kêu, chỉ tổng đếm bị cắt.
//
// 🟥 GIỚI HẠN CÓ CHỦ ĐÍCH — con số này XUYÊN NHÓM (§HF-SYNC-SILENT FIX-2):
//   · `SyncLog` schema HÔM NAY KHÔNG có cột `workspaceId`
//     (`prisma/schema.prisma model SyncLog` line 1164 — 10 field, không cột
//     nào định danh workspace);
//   · Dòng `lpp-cid-collision-opaque` bên writer (`sync-upsert.ts:1304-1314`)
//     ghi `cid: null` — không kèm identity per-CID cho ca opaque tổng;
//   · Do đó `count` trả về là TỔNG THẤT BẠI SYNC MỌI NHÓM, không quy được
//     về một workspace.
// Consumer CHỐI TRÁCH NHIỆM: caller phải TỰ SIẾT `role` trước khi cho phép
// consumer thấy con số này. Hiện chỉ có 1 caller: `dashboard/page.tsx` gate
// FOUNDER+ bằng `evaluateWsRole` (FIX-2). Route mở thêm consumer ⇒ cùng
// khuôn, hoặc mở khối §HF-SYNC-WORKSPACE-SCOPE (chưa cấp id) để bổ sung
// `workspaceId` vào SyncLog + resolveLppToken trả về identity — mà đó là
// khối chạm `src/app/api/lpp/**` (RULE-0), phải Jason phê chuẩn riêng.

import { prisma } from '@/lib/db';

export const SYNC_ALERT_SOURCES = [
  'lpp-opaque-revoked-token',
  'lpp-opaque-invalid-token',
  'lpp-cid-collision-opaque',
  'alert-engine-throw',
] as const;

export type SyncAlertSource = (typeof SYNC_ALERT_SOURCES)[number];
export type SyncAlert = { source: SyncAlertSource; count: number };

// §HF-ALERT-DROP · phân nhóm chuông theo NGHĨA (D203 · hai vế):
//   · nhóm TOKEN — vấn đề ở danh tính đường sync; hành động: cấp lại token.
//   · nhóm ENGINE — engine cảnh báo ném sau khi item đã lưu; hành động:
//                    kiểm engine cảnh báo / kênh gửi (Telegram/notify/DB).
// Banner ánh xạ nhóm → thông điệp riêng (V2). Hai nhóm cùng xuất hiện ⇒
// hai dòng, KHÔNG gộp số (D203 · vế mỗi bên).
export const TOKEN_ALERT_SOURCES: readonly SyncAlertSource[] = [
  'lpp-opaque-revoked-token',
  'lpp-opaque-invalid-token',
  'lpp-cid-collision-opaque',
];
export const ENGINE_ALERT_SOURCES: readonly SyncAlertSource[] = [
  'alert-engine-throw',
];

const HOURS_24_MS = 24 * 60 * 60 * 1000;
const TAKE_CAP = 5000;

export async function readSyncAlerts24h(): Promise<SyncAlert[]> {
  const since = new Date(Date.now() - HOURS_24_MS);
  const rows = await prisma.syncLog.findMany({
    where: {
      source: { in: [...SYNC_ALERT_SOURCES] },
      startedAt: { gte: since },
    },
    select: { source: true },
    take: TAKE_CAP,
  });
  const byCount = new Map<SyncAlertSource, number>();
  for (const r of rows) {
    if (r.source == null) continue;
    const s = r.source as SyncAlertSource;
    byCount.set(s, (byCount.get(s) || 0) + 1);
  }
  return SYNC_ALERT_SOURCES
    .filter((s) => (byCount.get(s) || 0) > 0)
    .map((s) => ({ source: s, count: byCount.get(s) || 0 }));
}
