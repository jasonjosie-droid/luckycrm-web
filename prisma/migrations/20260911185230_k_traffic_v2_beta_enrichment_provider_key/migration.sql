-- K-TRAFFIC-V2-β · D386 · EnrichmentProviderKey governance (mirror D361 AiKey shape).
-- 4 tables + indexes + partial unique + TRUNCATE TrafficSnapshot.
-- Mirror sources: 20260906000003_ai_key_request/migration.sql (partial-unique pattern)
-- + N1 AiKey migration precedent (grant/usage indexes).

-- ─── EnrichmentProviderKey ─────────────────────────────────────────────
CREATE TABLE "EnrichmentProviderKey" (
    "id" SERIAL PRIMARY KEY,
    "ownerUserId" INTEGER NOT NULL,
    "provider" TEXT NOT NULL,
    "keyEnc" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'delegatable',
    "lastUsedAt" TIMESTAMP(3),
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "EnrichmentProviderKey_ownerUserId_fkey"
      FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "EnrichmentProviderKey_ownerUserId_provider_idx"
  ON "EnrichmentProviderKey"("ownerUserId", "provider");
CREATE INDEX "EnrichmentProviderKey_provider_revokedAt_idx"
  ON "EnrichmentProviderKey"("provider", "revokedAt");

-- ─── EnrichmentProviderKeyGrant ────────────────────────────────────────
CREATE TABLE "EnrichmentProviderKeyGrant" (
    "id" SERIAL PRIMARY KEY,
    "granterId" INTEGER NOT NULL,
    "granteeId" INTEGER NOT NULL,
    "enrichmentProviderKeyId" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "EnrichmentProviderKeyGrant_granterId_fkey"
      FOREIGN KEY ("granterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EnrichmentProviderKeyGrant_granteeId_fkey"
      FOREIGN KEY ("granteeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EnrichmentProviderKeyGrant_enrichmentProviderKeyId_fkey"
      FOREIGN KEY ("enrichmentProviderKeyId") REFERENCES "EnrichmentProviderKey"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "EnrichmentProviderKeyGrant_granteeId_enrichmentProviderKeyId_key"
  ON "EnrichmentProviderKeyGrant"("granteeId", "enrichmentProviderKeyId");
CREATE INDEX "EnrichmentProviderKeyGrant_granteeId_enabled_idx"
  ON "EnrichmentProviderKeyGrant"("granteeId", "enabled");
CREATE INDEX "EnrichmentProviderKeyGrant_granterId_idx"
  ON "EnrichmentProviderKeyGrant"("granterId");

-- ─── EnrichmentProviderKeyRequest ──────────────────────────────────────
CREATE TABLE "EnrichmentProviderKeyRequest" (
  "id"            SERIAL PRIMARY KEY,
  "requesterId"   INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "workspaceId"   INTEGER NOT NULL,
  "provider"      VARCHAR(32) NOT NULL,
  "status"        VARCHAR(16) NOT NULL DEFAULT 'PENDING',
  "respondedById" INTEGER REFERENCES "User"("id") ON DELETE SET NULL,
  "respondedAt"   TIMESTAMP(3),
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT NOW()
);
CREATE INDEX "EnrichmentProviderKeyRequest_workspaceId_status_idx"
  ON "EnrichmentProviderKeyRequest"("workspaceId", "status");
CREATE INDEX "EnrichmentProviderKeyRequest_requesterId_status_idx"
  ON "EnrichmentProviderKeyRequest"("requesterId", "status");

-- Partial unique — one PENDING per (requester, provider) at a time. Prisma has
-- no partial-unique DSL, so this lives here only. Prisma db pull won't remove it.
-- Mirror of AiKeyRequest_pending_unique_idx (20260906000003_ai_key_request/).
CREATE UNIQUE INDEX "EnrichmentProviderKeyRequest_pending_unique_idx"
  ON "EnrichmentProviderKeyRequest"("requesterId", "provider")
  WHERE "status" = 'PENDING';

-- ─── EnrichmentProviderKeyUsage ────────────────────────────────────────
-- D386 diff from AiKeyUsage: creditsSpent/remainingAfter (Int) thay tokensIn/
-- tokensOut · GoAnyAPI is credit-based (GOANYAPI.md §4.5 pattern E).
-- costUsd BỎ khỏi schema — nếu cần USD tracking, quản lý ở billing layer (kỳ sau).
CREATE TABLE "EnrichmentProviderKeyUsage" (
    "id" SERIAL PRIMARY KEY,
    "userId" INTEGER NOT NULL,
    "effectiveKeyId" INTEGER NOT NULL,
    "provider" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "kind" TEXT,
    "creditsSpent" INTEGER,
    "remainingAfter" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'SUCCESS',
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "EnrichmentProviderKeyUsage_userId_createdAt_idx"
  ON "EnrichmentProviderKeyUsage"("userId", "createdAt");
CREATE INDEX "EnrichmentProviderKeyUsage_effectiveKeyId_createdAt_idx"
  ON "EnrichmentProviderKeyUsage"("effectiveKeyId", "createdAt");

-- ─── DATA MIGRATION · TRUNCATE TrafficSnapshot ─────────────────────────
-- D079 pre-golive · Q8 Jason phán 2026-09-11 · previous cache is all
-- 'similarweb-free' đang 403 dead, disposable. Post-γ, cache sẽ được refetch
-- từ sitedata-goany. Memory rule: feedback_lkcrm_pre_golive_data_disposable.
TRUNCATE TABLE "TrafficSnapshot";
