-- K7e · ĐÓNG LỖ projectCode (2026-08-17 · D113a · D79)
--
-- Trước migration này: `AffiliateOffer.projectCode` chỉ `VarChar(8)`, 0 index,
-- 0 unique. Luồng POST là `findMany` → validate → `create` — giữa đọc và ghi
-- KHÔNG khoá gì ⇒ 2 người tạo cùng lúc (hoặc bulk paste bấm đúp) có thể tạo
-- 2 dự án cùng mã trong 1 workspace. Đối chiếu: `landingDomain` có partial
-- unique thật ở migration 20260809000000_cockpit_a_project_schema/migration.sql
-- (§4). K7e đóng cùng lớp lỗ cho projectCode.
--
-- Đo prod 17/08 trước khi viết migration (D113a điều tra):
--   SELECT "workspaceId", UPPER("projectCode"), COUNT(*) FROM "AffiliateOffer"
--   WHERE "projectCode" IS NOT NULL
--   GROUP BY 1, 2 HAVING COUNT(*) > 1;
--   → 0 rows. Tổng: 1 hàng có code trên 1 workspace.
-- ⇒ CREATE UNIQUE INDEX an toàn — không có mã trùng nào để dọn.
--
-- LUẬT SQL ↔ APP (feedback_sql_guard_index_same_law):
--   Tầng app: validateProjectCode(rawCode).toUpperCase() so trong scope
--   1 workspace (src/lib/offers/project-code-rules.mjs).
--   Tầng SQL: UPPER("projectCode") trong scope (workspaceId, projectCode).
--   ⇒ CÙNG PHÉP CHUẨN HOÁ. Lệch = tạo được hai mã 'ABC' và 'abc' cùng workspace.
--
-- RANH GIỚI INDEX (bắt buộc ghi ở đây, không phải comment code):
--   - Index chỉ chặn TRÙNG Y HỆT (case-insensitive qua UPPER).
--   - LUẬT CƯỚP HỌ (`ABC` khi có `ABC2` — quan hệ tiền tố 3 ký tự gốc)
--     KHÔNG có index nào chặn được. Vẫn do validateProjectCode gác ở tầng app
--     (project-code-rules.mjs `family_hijack`).
--   - Bulk paste ĐỂ TRỐNG projectCode ⇒ index này không đụng bulk (WHERE
--     projectCode IS NOT NULL). Người dùng đặt mã sau ở tab Profile.
--
-- POST /api/offers bắt `P2002` từ index này → 409 (không để lọt 500). Xem
-- src/app/api/offers/route.ts.

-- Partial + expression unique — Prisma 5.22 không có cú pháp cho cả hai,
-- nên khai raw ở đây (tiền lệ: `AffiliateOffer_workspaceId_lower_landing`
-- ở migration cockpit_a_project_schema/migration.sql:102-104).
CREATE UNIQUE INDEX "AffiliateOffer_workspaceId_upper_projectCode_key"
  ON "AffiliateOffer" ("workspaceId", UPPER("projectCode"))
  WHERE "projectCode" IS NOT NULL;
