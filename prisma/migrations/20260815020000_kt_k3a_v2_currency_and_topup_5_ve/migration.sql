-- K3a-v2 · ĐƠN VỊ + GIÁ MUA (D86 huỷ K3a bản cũ, cook lại từ đầu)
-- References: INTENT_LOG D79 (pre-golive: migration phá huỷ OK, không backfill)
--             INTENT_LOG D88 (PIN/PO KHÔNG phải Loại TK — bỏ, không đoán ánh xạ)
--             INTENT_LOG D89 (Currency dùng chung toàn hệ, không có workspaceId)
--             SHEET_ANALYSIS §1 (5 vế đợt nạp: đích · nguồn · rate · phí=derived · TTVNĐ=derived)

-- ─── 1. Đếm + xoá dòng legacy (D88 "đếm và hiện lên") ───────────────────
DO $$
DECLARE
  cnt_pin_po INT;
  cnt_total  INT;
BEGIN
  SELECT COUNT(*) INTO cnt_pin_po FROM "CampaignTopup" WHERE "accountType" IN ('PIN', 'PO');
  SELECT COUNT(*) INTO cnt_total  FROM "CampaignTopup";
  RAISE NOTICE 'kt/K3a-v2 · CampaignTopup pre-migration: total=%, PIN/PO=% — TRUNCATE (D79 pre-golive, D88 no mapping guess)', cnt_total, cnt_pin_po;
END $$;

-- ─── 2. TRUNCATE (D79 pre-golive · D88 cấm đoán ánh xạ) ─────────────────
-- Nghiêm ngặt hơn DELETE FROM: reset identity + cascade tất cả FK (an toàn vì chưa golive).
TRUNCATE TABLE "CampaignTopup" RESTART IDENTITY CASCADE;

-- ─── 3. Bảng Currency (D89 · L24 · hạt giống 6 mã) ──────────────────────
CREATE TABLE "Currency" (
  "id"        SERIAL       PRIMARY KEY,
  "code"      VARCHAR(16)  NOT NULL,
  "name"      TEXT         NOT NULL,
  "decimals"  INTEGER      NOT NULL DEFAULT 2,
  "active"    BOOLEAN      NOT NULL DEFAULT true,
  "order"     INTEGER      NOT NULL DEFAULT 100,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Currency_code_key" UNIQUE ("code")
);

INSERT INTO "Currency" ("code", "name", "decimals", "order", "createdAt", "updatedAt") VALUES
  ('VND',  'Việt Nam Đồng', 0, 1,  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('USD',  'US Dollar',     2, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('USDT', 'Tether USD',    6, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('USDC', 'USD Coin',      6, 21, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('EUR',  'Euro',          2, 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('GBP',  'British Pound', 2, 31, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- ─── 4. Phẫu thuật CampaignTopup ────────────────────────────────────────

-- 4a. Bỏ cột suy ra buggy (D79 destructive · fix bug A prompt)
--     amountUsd cũ = amount(source)/rateUsd — sai vì trộn phí vào Quỹ Ads
--     feeAmount cũ = giá trị lưu — nay suy ra (source − dest)
ALTER TABLE "CampaignTopup" DROP COLUMN "amountUsd";
ALTER TABLE "CampaignTopup" DROP COLUMN "feeAmount";

-- 4b. Đổi tên rateUsd → rateVndPerUnit + mở rộng precision (VND/USDT ~25000+, USDT 6 decimals)
ALTER TABLE "CampaignTopup" DROP COLUMN "rateUsd";
ALTER TABLE "CampaignTopup" ADD COLUMN "rateVndPerUnit" DECIMAL(18, 8);

-- 4c. Thêm 2 vế mới: lượng nguồn + FK Currency
ALTER TABLE "CampaignTopup" ADD COLUMN "amountSource" DECIMAL(18, 6);
ALTER TABLE "CampaignTopup" ADD COLUMN "currencyId"   INTEGER;

-- 4d. FK Currency (SET NULL nếu Currency bị xoá — soft-delete active=false chống mất tham chiếu)
ALTER TABLE "CampaignTopup" ADD CONSTRAINT "CampaignTopup_currencyId_fkey"
  FOREIGN KEY ("currencyId") REFERENCES "Currency"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 4e. Index cho rateOfMonth aggregation (SHEET §1 · V3 khoá tháng × loạiTK × đơn vị × workspace)
--     🟥 V-FIX-1: KHÔNG có CHECK constraint trên accountType. Loại TK là DANH SÁCH MỞ (D90),
--     validate qua truy vấn `Taxonomy` (kind='ACCOUNT_TYPE') ở writer layer + màn CRUD FOUNDER+.
CREATE INDEX "CampaignTopup_currencyId_accountType_date_idx"
  ON "CampaignTopup" ("currencyId", "accountType", "date");

-- ─── 5. Taxonomy (M5 · V-FIX-1 · D90) ────────────────────────────────────
-- Kéo lên sớm cho `kind='ACCOUNT_TYPE'`. K7a mở rộng nốt 21 cột sheet Database.
-- Vì sao không dựng bảng AccountType riêng: tránh 3 khuôn danh mục (D90 · PLAN M3).
CREATE TABLE "Taxonomy" (
  "id"          SERIAL       PRIMARY KEY,
  "workspaceId" INTEGER,
  "kind"        VARCHAR(32)  NOT NULL,
  "value"       TEXT         NOT NULL,
  "parentValue" TEXT,
  "order"       INTEGER      NOT NULL DEFAULT 100,
  "active"      BOOLEAN      NOT NULL DEFAULT true,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "Taxonomy_kind_active_order_idx"    ON "Taxonomy" ("kind", "active", "order");
CREATE INDEX "Taxonomy_workspaceId_kind_idx"     ON "Taxonomy" ("workspaceId", "kind");

-- 🟥 Partial unique indexes — bẫy `@@unique` với NULL (feedback_sql_guard_index_same_law):
--   - GLOBAL (workspaceId IS NULL): (kind, value) unique.
--   - PER-WS  (workspaceId IS NOT NULL): (workspaceId, kind, value) unique.
-- Cả hai cùng một luật: 1 mã / 1 kind / 1 phạm vi (global | per-ws).
CREATE UNIQUE INDEX "Taxonomy_kind_value_global_key"
  ON "Taxonomy" ("kind", "value")
  WHERE "workspaceId" IS NULL;

CREATE UNIQUE INDEX "Taxonomy_workspaceId_kind_value_key"
  ON "Taxonomy" ("workspaceId", "kind", "value")
  WHERE "workspaceId" IS NOT NULL;

-- Hạt giống ACCOUNT_TYPE (global · D90 danh sách mở 4 giá trị đầu — thêm được ở CRUD):
INSERT INTO "Taxonomy" ("kind", "value", "order", "createdAt", "updatedAt") VALUES
  ('ACCOUNT_TYPE', 'Ngưỡng',  1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ACCOUNT_TYPE', 'Invoice', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ACCOUNT_TYPE', 'Thường',  3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('ACCOUNT_TYPE', 'MCC',     4, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
