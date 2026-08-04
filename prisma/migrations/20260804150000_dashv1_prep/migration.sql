-- Dashboard V1 · Phase A · Migration prep
-- ═════════════════════════════════════════════════════════════════════════
-- Additive columns for AffiliateOffer scale-ngang (refCode/fullLandingUrl/
-- setupProfile/parentOfferId), Campaign derivedRefCode, GoogleAdsAccount
-- tax/fee split, CommissionEntry gateway split.
--
-- Backfill primary refCode BEFORE swap UNIQUE constraint (PLAN P2 §4.1).
-- All new columns nullable — safe for prod hot rollout (RULE-3 additive).
-- ═════════════════════════════════════════════════════════════════════════

-- ═══ 1. AffiliateOffer additive columns ═══════════════════════════════
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "refCode"        VARCHAR(64);
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "fullLandingUrl" VARCHAR(512);
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "setupProfile"   JSONB;
ALTER TABLE "AffiliateOffer" ADD COLUMN IF NOT EXISTS "parentOfferId"  INTEGER;

DO $$ BEGIN
  ALTER TABLE "AffiliateOffer" ADD CONSTRAINT "AffiliateOffer_parentOffer_fkey"
    FOREIGN KEY ("parentOfferId") REFERENCES "AffiliateOffer"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ═══ 2. BACKFILL refCode='primary' for existing rows FIRST (PLAN P2) ══
-- Rationale: current NULLs are DISTINCT in Postgres UNIQUE semantics, but future
-- INSERTs with refCode='primary' would collide with any legacy row still NULL.
-- Normalize NULL→'primary' before applying the new UNIQUE constraint.
UPDATE "AffiliateOffer"
  SET "refCode" = 'primary'
  WHERE "refCode" IS NULL;

-- Safety check: no duplicate (workspaceId, landingDomain, 'primary') triples remain
DO $$
DECLARE dup_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO dup_count FROM (
    SELECT "workspaceId", "landingDomain", "refCode"
    FROM "AffiliateOffer"
    GROUP BY 1, 2, 3
    HAVING COUNT(*) > 1
  ) t;
  IF dup_count > 0 THEN
    RAISE EXCEPTION 'AffiliateOffer duplicate (ws, domain, primary) — manual dedupe required BEFORE constraint change. Found % duplicates.', dup_count;
  END IF;
END $$;

-- ═══ 3. Swap UNIQUE constraint ═════════════════════════════════════════
DO $$ BEGIN
  ALTER TABLE "AffiliateOffer" DROP CONSTRAINT "AffiliateOffer_workspaceId_offerName_key";
EXCEPTION WHEN undefined_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "AffiliateOffer" ADD CONSTRAINT "AffiliateOffer_workspaceId_landingDomain_refCode_key"
    UNIQUE ("workspaceId", "landingDomain", "refCode");
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ═══ 4. Campaign.derivedRefCode ═══════════════════════════════════════
ALTER TABLE "Campaign" ADD COLUMN IF NOT EXISTS "derivedRefCode" VARCHAR(64);

-- ═══ 5. GoogleAdsAccount tax/fee split ════════════════════════════════
ALTER TABLE "GoogleAdsAccount" ADD COLUMN IF NOT EXISTS "taxAmount"     NUMERIC(18,6);
ALTER TABLE "GoogleAdsAccount" ADD COLUMN IF NOT EXISTS "feeAmount"     NUMERIC(18,6);
ALTER TABLE "GoogleAdsAccount" ADD COLUMN IF NOT EXISTS "taxAmountUsd"  NUMERIC(18,6);
ALTER TABLE "GoogleAdsAccount" ADD COLUMN IF NOT EXISTS "feeAmountUsd"  NUMERIC(18,6);

-- ═══ 6. CommissionEntry gateway split ═════════════════════════════════
ALTER TABLE "CommissionEntry" ADD COLUMN IF NOT EXISTS "gatewayType"   VARCHAR(32);
ALTER TABLE "CommissionEntry" ADD COLUMN IF NOT EXISTS "gatewayFee"    NUMERIC(18,6);
ALTER TABLE "CommissionEntry" ADD COLUMN IF NOT EXISTS "gatewayFeeUsd" NUMERIC(18,6);

-- ═══ 7. Best-effort gatewayType infer from notes (idempotent guard) ═══
UPDATE "CommissionEntry" SET "gatewayType" = 'PAYPAL'
  WHERE "notes" ILIKE '%paypal%' AND "gatewayType" IS NULL;
UPDATE "CommissionEntry" SET "gatewayType" = 'WISE'
  WHERE "notes" ILIKE '%wise%' AND "gatewayType" IS NULL;
UPDATE "CommissionEntry" SET "gatewayType" = 'PAYONEER'
  WHERE "notes" ILIKE '%payoneer%' AND "gatewayType" IS NULL;
UPDATE "CommissionEntry" SET "gatewayType" = 'CRYPTO'
  WHERE ("notes" ILIKE '%crypto%' OR "notes" ILIKE '%btc%' OR "notes" ILIKE '%usdt%')
    AND "gatewayType" IS NULL;

-- ═══ 8. Explicit indexes for dashboard query patterns (PLAN P14 §4.4) ═
CREATE INDEX IF NOT EXISTS "Campaign_derivedRefCode_idx"
  ON "Campaign"("derivedRefCode");
CREATE INDEX IF NOT EXISTS "CommissionEntry_gatewayType_idx"
  ON "CommissionEntry"("gatewayType");
CREATE INDEX IF NOT EXISTS "DailyRollupByOffer_date_idx"
  ON "DailyRollupByOffer"("date");
CREATE INDEX IF NOT EXISTS "DailyRollup_workspaceId_date_idx"
  ON "DailyRollup"("workspaceId", "date");
-- (Expense_workspaceId_date_idx already exists in Prisma schema — @@index redundant guard)
CREATE INDEX IF NOT EXISTS "AffiliateOffer_parentOfferId_idx"
  ON "AffiliateOffer"("parentOfferId");
CREATE INDEX IF NOT EXISTS "Alert_relatedCid_status_idx"
  ON "Alert"("relatedCid", "status");
