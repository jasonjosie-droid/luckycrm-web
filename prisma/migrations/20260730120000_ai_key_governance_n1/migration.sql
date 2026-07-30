-- N1 AI Key Governance — 3 tables (AiKey + AiKeyGrant + AiKeyUsage)
-- Reference memory: project_lkcrm_ai_key_governance_v1

-- AiKey: user-scoped API keys per provider, encrypted at rest.
CREATE TABLE "AiKey" (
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
    CONSTRAINT "AiKey_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AiKey_ownerUserId_provider_idx" ON "AiKey"("ownerUserId", "provider");
CREATE INDEX "AiKey_provider_revokedAt_idx" ON "AiKey"("provider", "revokedAt");

-- AiKeyGrant: delegation of an AiKey to another user with toggle-able enabled.
CREATE TABLE "AiKeyGrant" (
    "id" SERIAL PRIMARY KEY,
    "granterId" INTEGER NOT NULL,
    "granteeId" INTEGER NOT NULL,
    "aiKeyId" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "AiKeyGrant_granterId_fkey" FOREIGN KEY ("granterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AiKeyGrant_granteeId_fkey" FOREIGN KEY ("granteeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AiKeyGrant_aiKeyId_fkey" FOREIGN KEY ("aiKeyId") REFERENCES "AiKey"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "AiKeyGrant_granteeId_aiKeyId_key" ON "AiKeyGrant"("granteeId", "aiKeyId");
CREATE INDEX "AiKeyGrant_granteeId_enabled_idx" ON "AiKeyGrant"("granteeId", "enabled");
CREATE INDEX "AiKeyGrant_granterId_idx" ON "AiKeyGrant"("granterId");

-- AiKeyUsage: audit trail for every AI call — which user, which resolved key, cost.
CREATE TABLE "AiKeyUsage" (
    "id" SERIAL PRIMARY KEY,
    "userId" INTEGER NOT NULL,
    "effectiveKeyId" INTEGER NOT NULL,
    "provider" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "kind" TEXT,
    "tokensIn" INTEGER,
    "tokensOut" INTEGER,
    "costUsd" DECIMAL(12,6),
    "status" TEXT NOT NULL DEFAULT 'SUCCESS',
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "AiKeyUsage_userId_createdAt_idx" ON "AiKeyUsage"("userId", "createdAt");
CREATE INDEX "AiKeyUsage_effectiveKeyId_createdAt_idx" ON "AiKeyUsage"("effectiveKeyId", "createdAt");
