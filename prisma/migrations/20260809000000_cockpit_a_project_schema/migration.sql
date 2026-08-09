-- project-cockpit · Phase A (2026-08-09) · Schema for /campaigns/overview
-- ═════════════════════════════════════════════════════════════════════════
-- Additive-only, TẤT CẢ nullable / có default. Rollback = drop cột, không
-- mất dữ liệu cũ (DATA_CONTRACT §7). Thứ tự khối:
--   1. AffiliateOffer     — 14 cột sheet "6. Research" + 2 cột ownership
--   2. GoogleAdsAccount   — affiliateOfferId Int? (INV-1 denormalize)
--   3. AccountStatementPeriod — campaigns Json? (root[6] chi tiêu campaign/kỳ)
--   4. Partial unique index — chống nhập trùng dự án theo workspace
--   5. Indexes phụ trợ cho query cockpit
--
-- Backfill KHÔNG chạy ở đây — tách riêng thành 2 script:
--   scripts/backfill-refcode.mjs        (mở rộng parser, chạy lại toàn bộ)
--   scripts/backfill-affiliate-offer-id.mjs (gán affiliateOfferId · INV-1)
-- ═════════════════════════════════════════════════════════════════════════

-- ═══ 1. AffiliateOffer · 14 cột sheet + 2 cột ownership ═════════════════
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "searchedAt"         TIMESTAMP(3);
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "projectCode"        VARCHAR(8);
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "niche"              VARCHAR(64);
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "trafficMonthly"     INTEGER;
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "commissionPct"      NUMERIC(8, 4);
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "minPay"             NUMERIC(18, 6);
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "payoutTerms"        VARCHAR(32);
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "tc1Nqc"             BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "tc2Trend"           BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "tc3Lifetime"        BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "tc4Enterprise"      BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "regStatus"          VARCHAR(16);
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "stage"              VARCHAR(32);
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "researchMeta"       JSONB;
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "assignedEmployeeId" INTEGER;
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "createdById"        INTEGER;

-- Managed FK: assignedEmployee (D9 · "ai chạy" ref). createdById là soft FK
-- (Int?, no @relation) — theo tiền lệ CommissionEntry.createdById line 1218,
-- giữ tính toàn vẹn kế toán khi User bị xoá.
DO $$ BEGIN
  ALTER TABLE "AffiliateOffer" ADD CONSTRAINT "AffiliateOffer_assignedEmployeeId_fkey"
    FOREIGN KEY ("assignedEmployeeId") REFERENCES "Employee"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ═══ 2. GoogleAdsAccount · affiliateOfferId (INV-1 denormalize) ════════
-- FK trỏ về AffiliateOffer cấp REF (parentOfferId IS NOT NULL). Backfill
-- ở script riêng — CID có >1 refCode → BỎ QUA + xuất báo cáo (không pro-rata).
ALTER TABLE "GoogleAdsAccount" ADD COLUMN IF NOT EXISTS "affiliateOfferId" INTEGER;

DO $$ BEGIN
  ALTER TABLE "GoogleAdsAccount" ADD CONSTRAINT "GoogleAdsAccount_affiliateOfferId_fkey"
    FOREIGN KEY ("affiliateOfferId") REFERENCES "AffiliateOffer"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ═══ 3. AccountStatementPeriod · campaigns Json? (root[6]) ══════════════
-- Ghi ở Phase B của cockpit (sync-upsert.ts). Shape: [{id,name,cost}].
-- N3 · closedAt != null → KHÔNG ghi đè.
ALTER TABLE "AccountStatementPeriod" ADD COLUMN IF NOT EXISTS "campaigns" JSONB;

-- ═══ 4. Partial unique index · chống nhập trùng dự án theo workspace ════
-- Áp dụng cho HÀNG CHA (parentOfferId IS NULL) — hàng con (link ref) giữ
-- unique cũ (workspaceId, landingDomain, refCode).
-- GUARD: nếu đã tồn tại (workspaceId, landingDomain) trùng ở hàng cha → RAISE
-- EXCEPTION → migration DỪNG. Người vận hành xử tay, KHÔNG tự xoá dữ liệu
-- (DATA_CONTRACT §7 · R7 · rule feedback_ask_before_touching_permissions_security).
-- Pattern: giống m1_composite_unique_email_code guard.
DO $$
DECLARE dup_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO dup_count FROM (
    SELECT "workspaceId", LOWER("landingDomain") AS d, COUNT(*) AS c
    FROM "AffiliateOffer"
    WHERE "parentOfferId" IS NULL
      AND "landingDomain" IS NOT NULL AND "landingDomain" <> ''
    GROUP BY "workspaceId", LOWER("landingDomain")
    HAVING COUNT(*) > 1
  ) t;
  IF dup_count > 0 THEN
    RAISE EXCEPTION 'project-cockpit A: % (workspaceId, landingDomain) đang trùng ở hàng cha (parentOfferId IS NULL). DỪNG migration. Xử tay trước khi rerun — KHÔNG tự xoá dữ liệu.', dup_count;
  END IF;
END $$;

-- Partial unique — Prisma không có cú pháp, viết SQL trực tiếp.
CREATE UNIQUE INDEX IF NOT EXISTS "AffiliateOffer_workspaceId_landingDomain_parent_key"
  ON "AffiliateOffer" ("workspaceId", "landingDomain")
  WHERE "parentOfferId" IS NULL;

-- ═══ 5. Indexes phụ trợ cho query cockpit ═══════════════════════════════
CREATE INDEX IF NOT EXISTS "GoogleAdsAccount_workspaceId_affiliateOfferId_idx"
  ON "GoogleAdsAccount" ("workspaceId", "affiliateOfferId");

CREATE INDEX IF NOT EXISTS "AffiliateOffer_workspaceId_assignedEmployeeId_idx"
  ON "AffiliateOffer" ("workspaceId", "assignedEmployeeId");

CREATE INDEX IF NOT EXISTS "AffiliateOffer_createdById_idx"
  ON "AffiliateOffer" ("createdById");
