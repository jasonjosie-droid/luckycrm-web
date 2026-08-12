-- IA/N0 · gỡ model Project + cột GoogleAdsAccount.projectId + TelegramConfig.projectId.
--
-- 🟥 DESTRUCTIVE MIGRATION có chủ đích (khác luật additive thường).
-- Được phép VÌ:
--   1. Guard cùng luật với DDL (RAISE EXCEPTION nếu bất kỳ FK còn dữ liệu)
--   2. pg_dump 2 bảng đã chụp trước (Jason chạy bước 0 · /root/backup-n0-<date>.sql)
--   3. Đo prod 2026-08-12 · web console DO:
--        project_rows     = 1  (ARCADS AI test row, không CID trỏ về)
--        cid_co_project   = 0
--        tele_co_project  = 0
--      ⇒ drop an toàn.
--
-- Rollback: restore từ backup /root/backup-n0-<date>.sql (pg_dump chỉ 2 bảng —
-- không nạp lại toàn DB). Bổ sung: revert commit refactor(ia/N0) để trả lại
-- schema.prisma + code paths.

-- ─── GUARD (SAME LAW AS DDL BELOW · sql-guard-index-same-law) ──────────
--
-- Guard đếm ĐÚNG những gì DDL sẽ phá âm thầm: 2 cột FK sẽ bị DROP COLUMN.
-- KHÔNG đếm Project rows — DROP TABLE là chủ đích, Jason đã biết + backup.
DO $$
DECLARE
  cid_ref  INT;
  tele_ref INT;
BEGIN
  SELECT count(*) INTO cid_ref  FROM "GoogleAdsAccount" WHERE "projectId" IS NOT NULL;
  SELECT count(*) INTO tele_ref FROM "TelegramConfig"   WHERE "projectId" IS NOT NULL;
  IF cid_ref > 0 OR tele_ref > 0 THEN
    RAISE EXCEPTION
      'N0 migration: dữ liệu vẫn tham chiếu Project — GoogleAdsAccount.projectId=%, TelegramConfig.projectId=%. Null-hoá thủ công trước khi apply (guard KHÔNG tự null: null-hoá giấu diếm = giấy chứng nhận giả).',
      cid_ref, tele_ref;
  END IF;
END $$;

-- ─── DROP CONSTRAINTS + COLUMNS ────────────────────────────────────────
--
-- GoogleAdsAccount có FK về Project (baseline P1, migration 20260728164500).
-- TelegramConfig chỉ có cột INTEGER — không có FK constraint (baseline). Cột
-- được thêm vào baseline như "loose reference"; workspaceId column tại
-- 20260803150000 đã thay thế vai trò scope.
ALTER TABLE "GoogleAdsAccount" DROP CONSTRAINT IF EXISTS "GoogleAdsAccount_projectId_fkey";
ALTER TABLE "GoogleAdsAccount" DROP COLUMN IF EXISTS "projectId";
ALTER TABLE "TelegramConfig"   DROP COLUMN IF EXISTS "projectId";

-- ─── DROP TABLE (last, sau khi mọi FK trỏ tới đã gỡ) ───────────────────
-- Postgres tự drop mọi thứ THUỘC Project (pkey, workspaceId_fkey,
-- ownerEmployeeId_fkey, workspaceId_code_key unique index, workspaceId_idx).
DROP TABLE IF EXISTS "Project";
