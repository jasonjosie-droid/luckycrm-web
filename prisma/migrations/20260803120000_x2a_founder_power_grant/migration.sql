-- go-live-3f X2a: FounderPowerGrant — MASTERMIND toggle Founder power per-workspace.
-- Additive, no backfill. Default OFF (absence of row = deny) — Q_D chốt.

CREATE TABLE IF NOT EXISTS "FounderPowerGrant" (
  id           SERIAL PRIMARY KEY,
  "workspaceId" INT NOT NULL,
  "powerKey"   TEXT NOT NULL,
  "grantedBy"  INT NULL,
  "createdAt"  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'FounderPowerGrant' AND constraint_name = 'FounderPowerGrant_workspaceId_fkey'
  ) THEN
    ALTER TABLE "FounderPowerGrant"
      ADD CONSTRAINT "FounderPowerGrant_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "Workspace"(id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "FounderPowerGrant_workspaceId_powerKey_key"
  ON "FounderPowerGrant"("workspaceId", "powerKey");
CREATE INDEX IF NOT EXISTS "FounderPowerGrant_workspaceId_idx"
  ON "FounderPowerGrant"("workspaceId");
