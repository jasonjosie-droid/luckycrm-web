-- P7 (2026-08-02) · Deep-Sync entity ingest — 9 additive models.
-- ADDITIVE ONLY: no ALTER on existing tables, no DROP. Backward-compatible.
-- Populated by LPP extension Tier 3 3B Deep sync via POST /api/extension/sync/deep-sync.

-- ─── AdGroupEntity ────────────────────────────────────────────
CREATE TABLE "AdGroupEntity" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT,
    "status" TEXT,
    "campaignId" TEXT,
    "campaignName" TEXT,
    "extRaw" JSONB,
    "extRawVersion" TEXT,
    "extRawAt" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdGroupEntity_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AdGroupEntity_accountId_externalId_key" ON "AdGroupEntity"("accountId", "externalId");
CREATE INDEX "AdGroupEntity_accountId_status_idx" ON "AdGroupEntity"("accountId", "status");
ALTER TABLE "AdGroupEntity" ADD CONSTRAINT "AdGroupEntity_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── KeywordEntity ────────────────────────────────────────────
CREATE TABLE "KeywordEntity" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "externalId" TEXT NOT NULL,
    "keywordText" TEXT,
    "matchType" TEXT,
    "status" TEXT,
    "adGroupId" TEXT,
    "qualityScore" INTEGER,
    "extRaw" JSONB,
    "extRawVersion" TEXT,
    "extRawAt" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KeywordEntity_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "KeywordEntity_accountId_externalId_key" ON "KeywordEntity"("accountId", "externalId");
CREATE INDEX "KeywordEntity_accountId_status_idx" ON "KeywordEntity"("accountId", "status");
ALTER TABLE "KeywordEntity" ADD CONSTRAINT "KeywordEntity_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── AdInventoryItem ──────────────────────────────────────────
CREATE TABLE "AdInventoryItem" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "externalId" TEXT NOT NULL,
    "adType" TEXT,
    "status" TEXT,
    "adGroupId" TEXT,
    "finalUrls" TEXT,
    "headline" TEXT,
    "extRaw" JSONB,
    "extRawVersion" TEXT,
    "extRawAt" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdInventoryItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AdInventoryItem_accountId_externalId_key" ON "AdInventoryItem"("accountId", "externalId");
CREATE INDEX "AdInventoryItem_accountId_status_idx" ON "AdInventoryItem"("accountId", "status");
ALTER TABLE "AdInventoryItem" ADD CONSTRAINT "AdInventoryItem_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── AssetItem ─────────────────────────────────────────────────
CREATE TABLE "AssetItem" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "externalId" TEXT NOT NULL,
    "assetType" TEXT,
    "name" TEXT,
    "status" TEXT,
    "extRaw" JSONB,
    "extRawVersion" TEXT,
    "extRawAt" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AssetItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AssetItem_accountId_externalId_key" ON "AssetItem"("accountId", "externalId");
CREATE INDEX "AssetItem_accountId_assetType_idx" ON "AssetItem"("accountId", "assetType");
ALTER TABLE "AssetItem" ADD CONSTRAINT "AssetItem_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── AudienceItem ──────────────────────────────────────────────
CREATE TABLE "AudienceItem" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT,
    "audienceType" TEXT,
    "memberCount" INTEGER,
    "status" TEXT,
    "extRaw" JSONB,
    "extRawVersion" TEXT,
    "extRawAt" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AudienceItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AudienceItem_accountId_externalId_key" ON "AudienceItem"("accountId", "externalId");
CREATE INDEX "AudienceItem_accountId_audienceType_idx" ON "AudienceItem"("accountId", "audienceType");
ALTER TABLE "AudienceItem" ADD CONSTRAINT "AudienceItem_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── LocationTarget ────────────────────────────────────────────
CREATE TABLE "LocationTarget" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "externalId" TEXT NOT NULL,
    "locationName" TEXT,
    "locationType" TEXT,
    "targetingMode" TEXT,
    "campaignId" TEXT,
    "extRaw" JSONB,
    "extRawVersion" TEXT,
    "extRawAt" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LocationTarget_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LocationTarget_accountId_externalId_key" ON "LocationTarget"("accountId", "externalId");
CREATE INDEX "LocationTarget_accountId_locationType_idx" ON "LocationTarget"("accountId", "locationType");
ALTER TABLE "LocationTarget" ADD CONSTRAINT "LocationTarget_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── PolicyIssue ───────────────────────────────────────────────
CREATE TABLE "PolicyIssue" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "externalId" TEXT NOT NULL,
    "severity" TEXT,
    "category" TEXT,
    "description" TEXT,
    "entityType" TEXT,
    "entityId" TEXT,
    "status" TEXT,
    "extRaw" JSONB,
    "extRawVersion" TEXT,
    "extRawAt" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PolicyIssue_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PolicyIssue_accountId_externalId_key" ON "PolicyIssue"("accountId", "externalId");
CREATE INDEX "PolicyIssue_accountId_severity_idx" ON "PolicyIssue"("accountId", "severity");
ALTER TABLE "PolicyIssue" ADD CONSTRAINT "PolicyIssue_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── AccountDevice ─────────────────────────────────────────────
CREATE TABLE "AccountDevice" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "externalId" TEXT NOT NULL,
    "deviceType" TEXT,
    "bidAdjustment" DECIMAL(10, 4),
    "status" TEXT,
    "extRaw" JSONB,
    "extRawVersion" TEXT,
    "extRawAt" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccountDevice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AccountDevice_accountId_externalId_key" ON "AccountDevice"("accountId", "externalId");
CREATE INDEX "AccountDevice_accountId_deviceType_idx" ON "AccountDevice"("accountId", "deviceType");
ALTER TABLE "AccountDevice" ADD CONSTRAINT "AccountDevice_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── PaymentMethodEntity ───────────────────────────────────────
CREATE TABLE "PaymentMethodEntity" (
    "id" SERIAL NOT NULL,
    "accountId" INTEGER NOT NULL,
    "externalId" TEXT NOT NULL,
    "methodType" TEXT,
    "cardLast4" TEXT,
    "cardBrand" TEXT,
    "displayName" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT,
    "billingCountry" TEXT,
    "extRaw" JSONB,
    "extRawVersion" TEXT,
    "extRawAt" TIMESTAMP(3),
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentMethodEntity_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PaymentMethodEntity_accountId_externalId_key" ON "PaymentMethodEntity"("accountId", "externalId");
CREATE INDEX "PaymentMethodEntity_accountId_isPrimary_idx" ON "PaymentMethodEntity"("accountId", "isPrimary");
ALTER TABLE "PaymentMethodEntity" ADD CONSTRAINT "PaymentMethodEntity_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
