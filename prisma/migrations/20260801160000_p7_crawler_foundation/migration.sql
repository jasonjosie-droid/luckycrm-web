-- P7 Crawler Foundation (2026-08-01)
-- Affiliate Discovery + Ads Transparency Spy + Bulk Campaign Generator suite
-- Ported from LuckyAds v0.32.50 + cybercoms-crawler v2.1.0

-- CreateTable: AffiliateProgram
CREATE TABLE "AffiliateProgram" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "domain" TEXT,
    "signupUrl" TEXT,
    "logoUrl" TEXT,
    "description" TEXT,
    "commission" TEXT,
    "commissionType" TEXT,
    "commissionRate" TEXT,
    "netPayout" TEXT,
    "minPay" TEXT,
    "cookieDuration" TEXT,
    "commissionDur" TEXT,
    "currency" TEXT,
    "category" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "autoApprove" BOOLEAN,
    "network" TEXT,
    "networkSignals" JSONB,
    "extra" JSONB,
    "crawledAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AffiliateProgram_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AffiliateProgram_platform_externalId_key" ON "AffiliateProgram"("platform", "externalId");
CREATE INDEX "AffiliateProgram_platform_status_idx" ON "AffiliateProgram"("platform", "status");
CREATE INDEX "AffiliateProgram_domain_idx" ON "AffiliateProgram"("domain");
CREATE INDEX "AffiliateProgram_network_idx" ON "AffiliateProgram"("network");

-- CreateTable: CrawlJob
CREATE TABLE "CrawlJob" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "triggeredBy" INTEGER NOT NULL,
    "triggerType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "totalFound" INTEGER NOT NULL DEFAULT 0,
    "totalNew" INTEGER NOT NULL DEFAULT 0,
    "totalUpdated" INTEGER NOT NULL DEFAULT 0,
    "totalDead" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "options" JSONB,
    "events" JSONB,

    CONSTRAINT "CrawlJob_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CrawlJob_platform_startedAt_idx" ON "CrawlJob"("platform", "startedAt" DESC);
CREATE INDEX "CrawlJob_status_idx" ON "CrawlJob"("status");

-- CreateTable: CrawlSnapshot
CREATE TABLE "CrawlSnapshot" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "offerIds" JSONB NOT NULL,
    "week" TEXT NOT NULL,
    "crawledAt" TIMESTAMP(3) NOT NULL,
    "prevId" TEXT,

    CONSTRAINT "CrawlSnapshot_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CrawlSnapshot_platform_crawledAt_idx" ON "CrawlSnapshot"("platform", "crawledAt" DESC);
CREATE INDEX "CrawlSnapshot_week_idx" ON "CrawlSnapshot"("week");

-- CreateTable: AdCreative (retention 3 tháng, orphan cleanup P9.C)
CREATE TABLE "AdCreative" (
    "id" TEXT NOT NULL,
    "advertiserId" TEXT NOT NULL,
    "creativeId" TEXT NOT NULL,
    "advertiserName" TEXT,
    "domain" TEXT,
    "format" TEXT NOT NULL,
    "firstShown" TIMESTAMP(3),
    "lastShown" TIMESTAMP(3),
    "daysRunning" INTEGER,
    "imageUrl" TEXT,
    "region" TEXT,
    "isOwner" BOOLEAN NOT NULL DEFAULT false,
    "ownerScore" INTEGER,
    "ownerSignals" JSONB,
    "crawledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdCreative_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AdCreative_advertiserId_idx" ON "AdCreative"("advertiserId");
CREATE INDEX "AdCreative_domain_idx" ON "AdCreative"("domain");
CREATE INDEX "AdCreative_lastShown_idx" ON "AdCreative"("lastShown" DESC);
CREATE INDEX "AdCreative_crawledAt_idx" ON "AdCreative"("crawledAt");

-- CreateTable: ProxyPool (proxyUrlEnc = AES-256-GCM via key-encryptor)
CREATE TABLE "ProxyPool" (
    "id" TEXT NOT NULL,
    "proxyUrlEnc" TEXT NOT NULL,
    "label" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "failCount" INTEGER NOT NULL DEFAULT 0,
    "lastUsedAt" TIMESTAMP(3),
    "lastTestedAt" TIMESTAMP(3),
    "lastTestOk" BOOLEAN,
    "addedBy" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProxyPool_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ProxyPool_active_idx" ON "ProxyPool"("active");

-- CreateTable: CrawlSchedule
CREATE TABLE "CrawlSchedule" (
    "id" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "cadence" TEXT NOT NULL,
    "hourUtc" INTEGER,
    "dayOfWeek" INTEGER,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastRunAt" TIMESTAMP(3),
    "nextRunAt" TIMESTAMP(3),
    "updatedBy" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrawlSchedule_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CrawlSchedule_platform_key" ON "CrawlSchedule"("platform");

-- CreateTable: TrafficSnapshot (SimilarWeb cache, 24h TTL)
CREATE TABLE "TrafficSnapshot" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "metrics" JSONB,
    "extended" JSONB,
    "trend" TEXT,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrafficSnapshot_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TrafficSnapshot_domain_idx" ON "TrafficSnapshot"("domain");
CREATE INDEX "TrafficSnapshot_expiresAt_idx" ON "TrafficSnapshot"("expiresAt");

-- CreateTable: DunsRecord
CREATE TABLE "DunsRecord" (
    "id" TEXT NOT NULL,
    "dunsNumber" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "address" TEXT,
    "registrationStatus" TEXT,
    "foundAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DunsRecord_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DunsRecord_dunsNumber_key" ON "DunsRecord"("dunsNumber");
CREATE INDEX "DunsRecord_country_idx" ON "DunsRecord"("country");
CREATE INDEX "DunsRecord_companyName_idx" ON "DunsRecord"("companyName");

-- CreateTable: CampaignBatchJob (Gemini batch mode, resume qua restart)
CREATE TABLE "CampaignBatchJob" (
    "id" TEXT NOT NULL,
    "batchName" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "totalDomains" INTEGER NOT NULL,
    "completedDomains" INTEGER NOT NULL DEFAULT 0,
    "triggeredBy" INTEGER NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "lastPolledAt" TIMESTAMP(3),
    "requestPayload" JSONB,
    "resultPayload" JSONB,
    "error" TEXT,

    CONSTRAINT "CampaignBatchJob_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CampaignBatchJob_status_idx" ON "CampaignBatchJob"("status");
