-- Feature entitlements: per-workspace opt-in access to gated modules.
-- Additive only — no backfill (every workspace starts with zero grants = hidden).
CREATE TABLE "FeatureGrant" (
  "id" SERIAL NOT NULL,
  "workspaceId" INTEGER NOT NULL,
  "featureKey" TEXT NOT NULL,
  "grantedBy" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FeatureGrant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FeatureGrant_workspaceId_featureKey_key" ON "FeatureGrant"("workspaceId", "featureKey");
CREATE INDEX "FeatureGrant_workspaceId_idx" ON "FeatureGrant"("workspaceId");

ALTER TABLE "FeatureGrant" ADD CONSTRAINT "FeatureGrant_workspaceId_fkey"
  FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
