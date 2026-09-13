-- K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D420 · D426 · D434 · D438 · D079 · D415
-- Drop-legacy migration. Six actions in the required order:
--   1. DELETE AffiliateOfferCriterion rows (FK Restrict on Taxonomy prevents drop)
--   2. DELETE Taxonomy CRITERIA + PPC_STATUS rows (D434 fold)
--   3. DELETE M1 outcome-probe seed rows (D079/D415 pre-golive · Path C D438 clean-start)
--   4. DROP AffiliateOfferCriterion table (was empty)
--   5. DROP 7 legacy AffiliateOffer columns (regEmail · regPasswordEnc · kycName ·
--      walletType · walletAddress · registeredAt · ppcStatus)
--   6. (deferred to kỳ 4/5 per D438 · not this migration): parentOfferId · refCode
--      · GoogleAdsAccount.affiliateOfferId
--
-- Migration schema-first per deploy.yml:169 — CI runs `prisma migrate deploy`
-- BEFORE rollout, so a failing DELETE/DROP halts deploy cleanly, container
-- keeps serving old schema. Rollback = restore backup (D079 disposable).

-- ─── Step 1 · DELETE AffiliateOfferCriterion rows ────────────────────────
-- FK Restrict on Taxonomy(id) → must clear referrers before Taxonomy DELETE.
-- Also serves the table DROP that follows (empty table drops without CASCADE).
DELETE FROM "AffiliateOfferCriterion";

-- ─── Step 2 · DELETE Taxonomy CRITERIA + PPC_STATUS rows (D434 fold) ─────
-- workspaceId IS NULL (Taxonomy is shared per-tenant unless K7a-v2 overrides).
DELETE FROM "Taxonomy" WHERE kind IN ('CRITERIA', 'PPC_STATUS');

-- ─── Step 3 · DELETE M1 outcome-probe seed rows (D079 · D415 · D438) ─────
-- Order matters: children first (RefLinkViaHistory → RefLink →
-- OfferProfileParticipation → AffiliateNetworkAccount → AffiliateProfile →
-- OfferDomainPrefix). AffiliateOffer.id=41 (everbee.io · projectCode=EVR) also
-- goes: it was created by the probe with the M1 EVR algorithm; M2 D437 shifts
-- to EVER, so the row would be orphaned label anyway.
--
-- Probe artifacts as measured on prod (workspaceId=3):
--   AffiliateProfile.id=1 (NVM-01 · owner=1)
--   AffiliateNetworkAccount.id=1 (CJ Affiliate no-password · marketplace)
--   AffiliateNetworkAccount.id=2 (Impact self-hosted from participation)
--   AffiliateOffer.id=41 (everbee.io · EVR)
--   OfferProfileParticipation.id=1 (EVR-NVM-01)
--   RefLink.id=1 (EVR-NVM-01-L01 · currentViaCode=vxyz)
--   RefLink.id=2 (EVR-NVM-01-L02 · currentViaCode=efgh)
--   RefLinkViaHistory (2 rows for RefLink.id=1: abcd closed · vxyz open)
--   OfferDomainPrefix (1 row: everbee.io → EVR)

DELETE FROM "RefLinkViaHistory" WHERE "refLinkId" IN (
  SELECT id FROM "RefLink" WHERE code LIKE 'EVR-NVM-01-L%'
);
DELETE FROM "RefLink" WHERE code LIKE 'EVR-NVM-01-L%';
DELETE FROM "OfferProfileParticipation" WHERE code = 'EVR-NVM-01';
-- Both accounts: the self-hosted 1-1 row (selfHostedOfferId=41) + the CJ marketplace row.
DELETE FROM "AffiliateNetworkAccount"
  WHERE "profileId" IN (SELECT id FROM "AffiliateProfile" WHERE "profileCode" = 'NVM-01');
DELETE FROM "AffiliateProfile" WHERE "profileCode" = 'NVM-01';
DELETE FROM "AffiliateOffer" WHERE "projectCode" = 'EVR' AND "landingDomain" = 'everbee.io';
DELETE FROM "OfferDomainPrefix" WHERE "rootDomain" = 'everbee.io' AND code = 'EVR';

-- ─── Step 4 · DROP AffiliateOfferCriterion table ─────────────────────────
-- Prisma-generated statements (from `prisma migrate diff --script`).

-- DropForeignKey
ALTER TABLE "AffiliateOfferCriterion" DROP CONSTRAINT "AffiliateOfferCriterion_offerId_fkey";

-- DropForeignKey
ALTER TABLE "AffiliateOfferCriterion" DROP CONSTRAINT "AffiliateOfferCriterion_taxonomyId_fkey";

-- ─── Step 5 · DROP 7 legacy AffiliateOffer columns ──────────────────────
-- AlterTable
ALTER TABLE "AffiliateOffer" DROP COLUMN "kycName",
DROP COLUMN "ppcStatus",
DROP COLUMN "regEmail",
DROP COLUMN "regPasswordEnc",
DROP COLUMN "registeredAt",
DROP COLUMN "walletAddress",
DROP COLUMN "walletType";

-- DropTable
DROP TABLE "AffiliateOfferCriterion";
