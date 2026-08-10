-- project-cockpit · Phase B (2026-08-10) · cards[] cho AccountStatementPeriod
-- ═════════════════════════════════════════════════════════════════════════
-- D14 hướng (a) — Jason chốt 2026-08-10.
--
-- Đặt ở AccountStatementPeriod (KHÔNG ở GoogleAdsAccount) vì 4 lý do:
--   1. cards[] sinh từ giao dịch TRONG MỘT KỲ — cùng nguồn với `campaigns`.
--   2. GoogleAdsAccount là snapshot vô hướng, ghi đè mỗi sync ⇒ mất lịch sử.
--   3. L-5 cần "kỳ T7 CID này trả bằng thẻ nào", không "hiện giờ gắn thẻ nào".
--   4. `closedAt` đã sẵn — dùng lại luật với `campaigns`, không phát minh luật mới.
--
-- Additive-only, nullable, rollback = drop cột.
-- 🟥 KHÔNG sửa migration khối A (20260809000000_cockpit_a_project_schema) —
--    đã apply trên prod (origin/main = 2ca2d60 xác nhận 2026-08-10).
-- ═════════════════════════════════════════════════════════════════════════

ALTER TABLE "AccountStatementPeriod" ADD COLUMN IF NOT EXISTS "cards" JSONB;
