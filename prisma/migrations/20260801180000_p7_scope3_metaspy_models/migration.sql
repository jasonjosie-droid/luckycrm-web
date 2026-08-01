-- P7 scope 3 MetaSpy foundation — 4 model cross-link Ads Scanner ↔ Traffic ↔ SpyHub ↔ Affiliate.
-- Additive: chỉ CREATE TABLE mới, không đụng data cũ. Rollback: DROP CASCADE 4 table + xoá row _prisma_migrations.

-- SpyDomain — SpyHub domain library.
CREATE TABLE "SpyDomain" (
  "id" TEXT NOT NULL,
  "domain" TEXT NOT NULL,
  "source" TEXT NOT NULL,
  "notes" TEXT,
  "metadata" JSONB,
  "addedBy" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SpyDomain_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SpyDomain_domain_key" ON "SpyDomain"("domain");
CREATE INDEX "SpyDomain_source_idx" ON "SpyDomain"("source");
CREATE INDEX "SpyDomain_createdAt_idx" ON "SpyDomain"("createdAt");

-- SpyAdvertiser — SpyHub advertiser library.
CREATE TABLE "SpyAdvertiser" (
  "id" TEXT NOT NULL,
  "advertiserId" TEXT NOT NULL,
  "advertiserName" TEXT NOT NULL,
  "country" TEXT,
  "source" TEXT NOT NULL DEFAULT 'ads_scanner',
  "metadata" JSONB,
  "addedBy" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SpyAdvertiser_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SpyAdvertiser_advertiserId_country_key" ON "SpyAdvertiser"("advertiserId", "country");
CREATE INDEX "SpyAdvertiser_advertiserName_idx" ON "SpyAdvertiser"("advertiserName");

-- AdsScanSession — Ads Scanner scan history.
CREATE TABLE "AdsScanSession" (
  "id" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "targets" JSONB NOT NULL,
  "format" TEXT NOT NULL DEFAULT 'ALL',
  "limit" INTEGER NOT NULL DEFAULT 0,
  "startDate" TEXT,
  "endDate" TEXT,
  "country" TEXT,
  "status" TEXT NOT NULL DEFAULT 'running',
  "totalTargets" INTEGER NOT NULL DEFAULT 0,
  "doneTargets" INTEGER NOT NULL DEFAULT 0,
  "totalCreatives" INTEGER NOT NULL DEFAULT 0,
  "errorMessage" TEXT,
  "triggeredBy" INTEGER NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedAt" TIMESTAMP(3),
  CONSTRAINT "AdsScanSession_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AdsScanSession_status_idx" ON "AdsScanSession"("status");
CREATE INDEX "AdsScanSession_startedAt_idx" ON "AdsScanSession"("startedAt");
CREATE INDEX "AdsScanSession_triggeredBy_idx" ON "AdsScanSession"("triggeredBy");

-- TrafficBatch — Traffic Analysis batch grouping.
CREATE TABLE "TrafficBatch" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "domains" JSONB NOT NULL,
  "createdBy" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TrafficBatch_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TrafficBatch_createdBy_idx" ON "TrafficBatch"("createdBy");
