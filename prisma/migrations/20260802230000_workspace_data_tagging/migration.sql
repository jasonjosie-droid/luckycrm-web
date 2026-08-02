-- P8 Workspace Go-Live P2 (2026-08-02)
-- Data-layer workspace tagging for GoogleAdsAccount.
-- Backfill existing NULL rows → MASTERMIND_ROOT workspace, then make column NOT NULL
-- and add FK constraint + index. Employee/Project.workspaceId stay nullable (deferred).

-- 1. Backfill NULL workspaceId → MASTERMIND_ROOT
UPDATE "GoogleAdsAccount"
SET "workspaceId" = (SELECT "id" FROM "Workspace" WHERE "slug" = 'mastermind-root' LIMIT 1)
WHERE "workspaceId" IS NULL;

-- 2. Safety: fail if any row still NULL (means MASTERMIND_ROOT missing — migration order bug)
DO $$
DECLARE
  null_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO null_count FROM "GoogleAdsAccount" WHERE "workspaceId" IS NULL;
  IF null_count > 0 THEN
    RAISE EXCEPTION 'P2 backfill failed: % GoogleAdsAccount rows still have NULL workspaceId. Check MASTERMIND_ROOT workspace exists.', null_count;
  END IF;
END $$;

-- 3. Make NOT NULL
ALTER TABLE "GoogleAdsAccount" ALTER COLUMN "workspaceId" SET NOT NULL;

-- 4. Add FK constraint (idempotent — skip if already exists)
DO $$
BEGIN
  ALTER TABLE "GoogleAdsAccount"
    ADD CONSTRAINT "GoogleAdsAccount_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 5. Index for workspace-scoped queries
CREATE INDEX IF NOT EXISTS "GoogleAdsAccount_workspaceId_idx" ON "GoogleAdsAccount"("workspaceId");
