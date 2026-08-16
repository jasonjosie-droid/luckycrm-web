-- K7b · HỒ SƠ DỰ ÁN v2 (D51·D52·D54·D55·D56·D79·D90·D93·D101a·D104·D108)
--
-- Thứ tự làm việc (FIX-1 · MASTER 2026-08-17):
--   1a. ADD 12 cột mới (6 hồ sơ + 6 tài khoản)
--   1b. CREATE bảng nối AffiliateOfferCriterion + index — TRƯỚC khi xoá nguồn
--   1c. INSERT ánh xạ tc* → CRITERIA (JOIN Taxonomy theo nhánh offer.nicheMajor)
--       + RAISE NOTICE con số ánh xạ để log Deploy nhìn thấy được, không phải lời khai
--   1d. Seed 2 kind TIER (TRAFFIC_TIER + MIN_PAY_TIER · D108b)
--   1e. DROP 4 cột tc* — SAU CÙNG (nguồn còn thì bước 1c mới có gì để đọc)
--
-- 🟥 Bản trước (07ac6b2) DROP tc* Ở TRÊN INSERT ⇒ câu ánh xạ KHÔNG THỂ TỒN TẠI.
--    Prod đo được 0/0 tc* active — nhưng đó không phải bằng chứng migration đúng;
--    bê khuôn sang môi trường có dữ liệu là mất trắng, im lặng (PLAN §5 K7b V3
--    "ánh xạ cột cũ KHÔNG mất dữ liệu"). Con số cuối cùng đến từ log Deploy,
--    không từ phép đo prod đứng riêng.
--
-- Ánh xạ (PLAN §5 K7b V3):
--   tc1Nqc        → CRITERIA/Advertiser        (có ở cả 3 nhánh)
--   tc2Trend      → CRITERIA/Trend             (có ở cả 3 nhánh)
--   tc3Lifetime   → CRITERIA/Recurring         (CHỈ nhánh 'Số')
--   tc4Enterprise → CRITERIA/Enterprise Plan   (CHỈ nhánh 'Số')
--
-- Ghép nhánh: JOIN Taxonomy trên (kind='CRITERIA', value=<tiêu chí>,
-- parentValue = offer.nicheMajor). Offer chưa có nicheMajor / nicheMajor
-- không có tiêu chí đích ⇒ JOIN tự bỏ qua — CẤM tự tạo tiêu chí mới, CẤM gán
-- bừa sang nhánh khác (E4 · D88).
--
-- ⚠️ Ranh giới CẤM (đã comment trong K7a-v2):
--   - WALLET_TYPE là NHÃN trên hồ sơ offer, KHÁC TreasuryAccount (K9b).
--   - Giá trị lưu `minPay`/`trafficMonthly` VẪN LÀ SỐ THẬT (D56); MIN_PAY_TIER/
--     TRAFFIC_TIER chỉ để NÚT BẤM NHANH. Mục 'Other' của MIN_PAY_TIER ⇒ không điền gì.

-- ======================================================================
-- 1a) AffiliateOffer · THÊM 12 cột (6 hồ sơ + 6 tài khoản)
-- ======================================================================
ALTER TABLE "AffiliateOffer"
  ADD COLUMN "startedAt"      TIMESTAMP(3),
  ADD COLUMN "stoppedAt"      TIMESTAMP(3),
  ADD COLUMN "ppcStatus"      VARCHAR(32),
  ADD COLUMN "nicheMajor"     VARCHAR(32),
  ADD COLUMN "supportEmail"   VARCHAR(255),
  ADD COLUMN "rating"         INTEGER,
  ADD COLUMN "walletType"     VARCHAR(32),
  ADD COLUMN "regEmail"       VARCHAR(255),
  ADD COLUMN "regPasswordEnc" TEXT,
  ADD COLUMN "kycName"        VARCHAR(255),
  ADD COLUMN "walletAddress"  VARCHAR(255),
  ADD COLUMN "registeredAt"   TIMESTAMP(3);

-- ======================================================================
-- 1b) AffiliateOfferCriterion · bảng nối tiêu chí động (V3 · D52)
--     Trỏ Taxonomy bằng ID (không phải chuỗi): đổi tên tiêu chí ở Catalog thì
--     liên kết vẫn đúng, không phải cascade dữ liệu offer.
--     onDelete Restrict — cỗ máy REFERENCED_BY của K7a-v2 sẽ ép soft-delete
--     ở CỬA GHI (catalog-rules.mjs), FK Restrict là hàng rào cuối.
-- ======================================================================
CREATE TABLE "AffiliateOfferCriterion" (
  "id"         SERIAL PRIMARY KEY,
  "offerId"    INTEGER NOT NULL,
  "taxonomyId" INTEGER NOT NULL,
  "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AffiliateOfferCriterion_offerId_fkey" FOREIGN KEY ("offerId")
    REFERENCES "AffiliateOffer"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AffiliateOfferCriterion_taxonomyId_fkey" FOREIGN KEY ("taxonomyId")
    REFERENCES "Taxonomy"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "AffiliateOfferCriterion_offer_taxonomy_key"
  ON "AffiliateOfferCriterion" ("offerId", "taxonomyId");
CREATE INDEX "AffiliateOfferCriterion_taxonomyId_idx"
  ON "AffiliateOfferCriterion" ("taxonomyId");

-- ======================================================================
-- 1c) ÁNH XẠ tc1..tc4 → AffiliateOfferCriterion (TRƯỚC khi DROP COLUMN)
--     Ghép nhánh chặt bằng JOIN Taxonomy.parentValue = offer.nicheMajor.
--     Dòng offer không có tiêu chí đích trong nhánh của mình ⇒ JOIN tự bỏ qua
--     (không tạo tiêu chí mới, không gán bừa). RAISE NOTICE in con số ánh xạ +
--     tổng offer có ≥1 tc* active để log Deploy thấy rõ, không phải lời khai.
-- ======================================================================
DO $$
DECLARE
  active_tc_offers INT;
  mapped_count     INT;
BEGIN
  SELECT COUNT(*) INTO active_tc_offers
  FROM "AffiliateOffer"
  WHERE COALESCE("tc1Nqc", false)
     OR COALESCE("tc2Trend", false)
     OR COALESCE("tc3Lifetime", false)
     OR COALESCE("tc4Enterprise", false);

  INSERT INTO "AffiliateOfferCriterion" ("offerId", "taxonomyId")
  SELECT o.id, t.id
    FROM "AffiliateOffer" o
    JOIN "Taxonomy" t
      ON t.kind = 'CRITERIA' AND t.value = 'Advertiser'
     AND t."parentValue" = o."nicheMajor"
     AND t.active = true  AND t."workspaceId" IS NULL
   WHERE o."tc1Nqc" = true
   UNION ALL
  SELECT o.id, t.id
    FROM "AffiliateOffer" o
    JOIN "Taxonomy" t
      ON t.kind = 'CRITERIA' AND t.value = 'Trend'
     AND t."parentValue" = o."nicheMajor"
     AND t.active = true  AND t."workspaceId" IS NULL
   WHERE o."tc2Trend" = true
   UNION ALL
  SELECT o.id, t.id
    FROM "AffiliateOffer" o
    JOIN "Taxonomy" t
      ON t.kind = 'CRITERIA' AND t.value = 'Recurring'
     AND t."parentValue" = o."nicheMajor"
     AND t.active = true  AND t."workspaceId" IS NULL
   WHERE o."tc3Lifetime" = true
   UNION ALL
  SELECT o.id, t.id
    FROM "AffiliateOffer" o
    JOIN "Taxonomy" t
      ON t.kind = 'CRITERIA' AND t.value = 'Enterprise Plan'
     AND t."parentValue" = o."nicheMajor"
     AND t.active = true  AND t."workspaceId" IS NULL
   WHERE o."tc4Enterprise" = true
  ON CONFLICT ("offerId", "taxonomyId") DO NOTHING;

  GET DIAGNOSTICS mapped_count = ROW_COUNT;

  RAISE NOTICE
    '[K7b tc*->CRITERIA] Anh xa % dong vao AffiliateOfferCriterion tu % offer co >=1 tc* active. Con lai % dong tc* khong co tieu chi dich (offer thieu nicheMajor hoac tc3/tc4 khong o nhanh So) - da bo qua co chu dinh (E4 D88).',
    mapped_count,
    active_tc_offers,
    (
      (SELECT COUNT(*) FROM "AffiliateOffer" WHERE COALESCE("tc1Nqc", false))
    + (SELECT COUNT(*) FROM "AffiliateOffer" WHERE COALESCE("tc2Trend", false))
    + (SELECT COUNT(*) FROM "AffiliateOffer" WHERE COALESCE("tc3Lifetime", false))
    + (SELECT COUNT(*) FROM "AffiliateOffer" WHERE COALESCE("tc4Enterprise", false))
    ) - mapped_count;
END
$$;

-- ======================================================================
-- 1d) Seed 2 kind mới TRAFFIC_TIER (8) + MIN_PAY_TIER (9) — global (D108b)
--     Bất biến K7a `9 + 1 + 2×n = 16` đổi thành `11 + 1 + 2×n = 18` sau khối này
--     (18 nạp + 6 loại = 24 cột sheet). K7b V6 (g) sửa guard K7a có chủ đích.
-- ======================================================================
INSERT INTO "Taxonomy" ("workspaceId", "kind", "value", "parentValue", "order", "createdAt", "updatedAt") VALUES
-- TRAFFIC_TIER (8 · D108b) — thang bậc chọn traffic, giá trị lưu là SỐ THẬT
  (NULL, 'TRAFFIC_TIER', '<10K',      NULL, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'TRAFFIC_TIER', '10K-50K',   NULL, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'TRAFFIC_TIER', '50K-100K',  NULL, 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'TRAFFIC_TIER', '100K-500K', NULL, 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'TRAFFIC_TIER', '500K-1M',   NULL, 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'TRAFFIC_TIER', '1M-5M',     NULL, 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'TRAFFIC_TIER', '5M-10M',    NULL, 70, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'TRAFFIC_TIER', '10M+',      NULL, 80, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
-- MIN_PAY_TIER (9 · D108b) — 'Other' ⇒ không điền gì (mở gõ tay)
  (NULL, 'MIN_PAY_TIER', '$0',        NULL, 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'MIN_PAY_TIER', '$10',       NULL, 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'MIN_PAY_TIER', '$25',       NULL, 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'MIN_PAY_TIER', '$50',       NULL, 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'MIN_PAY_TIER', '$100',      NULL, 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'MIN_PAY_TIER', '$200',      NULL, 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'MIN_PAY_TIER', '$500',      NULL, 70, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'MIN_PAY_TIER', '$1000',     NULL, 80, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (NULL, 'MIN_PAY_TIER', 'Other',     NULL, 90, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- ======================================================================
-- 1e) AffiliateOffer · DROP 4 cột tc* — SAU CÙNG (nguồn đã được ánh xạ ở 1c)
--     Bản trước xếp bước này TRƯỚC 1c ⇒ ánh xạ không có nguồn để đọc; MASTER
--     FIX-1 (16/08) đảo thứ tự. Prod đo 0/0 tc* active không cứu được khuôn sai.
-- ======================================================================
ALTER TABLE "AffiliateOffer"
  DROP COLUMN "tc1Nqc",
  DROP COLUMN "tc2Trend",
  DROP COLUMN "tc3Lifetime",
  DROP COLUMN "tc4Enterprise";
