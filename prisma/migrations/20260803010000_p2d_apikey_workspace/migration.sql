-- P8 Workspace Go-Live P2.D (2026-08-03)
-- ApiKey.workspaceId NOT NULL + FK + index. Backfill existing keys →
-- MASTERMIND_ROOT (created by Jason bootstrap). Keys created by MASTERMIND
-- users will bypass workspace scope in api-auth (checked runtime via User.isMastermind).

ALTER TABLE "ApiKey" ADD COLUMN IF NOT EXISTS "workspaceId" INTEGER;

UPDATE "ApiKey"
SET "workspaceId" = (SELECT "id" FROM "Workspace" WHERE "slug" = 'mastermind-root' LIMIT 1)
WHERE "workspaceId" IS NULL;

DO $$
DECLARE
  null_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO null_count FROM "ApiKey" WHERE "workspaceId" IS NULL;
  IF null_count > 0 THEN
    RAISE EXCEPTION 'P2.D ApiKey backfill failed: % rows still NULL', null_count;
  END IF;
END $$;

ALTER TABLE "ApiKey" ALTER COLUMN "workspaceId" SET NOT NULL;

DO $$
BEGIN
  ALTER TABLE "ApiKey"
    ADD CONSTRAINT "ApiKey_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "ApiKey_workspaceId_idx" ON "ApiKey"("workspaceId");
