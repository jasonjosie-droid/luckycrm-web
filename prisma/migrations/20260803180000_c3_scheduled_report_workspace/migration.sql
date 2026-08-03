-- C3 fix (2026-08-03): ScheduledReport had NO workspaceId → any authed user
-- could enumerate every tenant's scheduled reports (recipient emails/cron/filter)
-- via GET /api/reports, and any ADMIN could PUT/DELETE another tenant's row.
--
-- Migration:
--   1. Add nullable workspaceId column + FK + index.
--   2. Backfill from ScheduledReport.createdById → user's default Membership.workspaceId
--      (isDefault=true row). If none found, fall back to system-root workspace.
--   3. Fail loudly if any row still NULL after backfill (guard against silent
--      cross-tenant scope leaks when the code below assumes NOT NULL).
--   4. Set NOT NULL.
--
-- Pattern mirrors pb3 / pb3b / p2c backfill migrations already in this repo.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'ScheduledReport' AND column_name = 'workspaceId'
  ) THEN
    ALTER TABLE "ScheduledReport" ADD COLUMN "workspaceId" INT;

    -- Backfill from creator's default membership.
    UPDATE "ScheduledReport" sr
    SET "workspaceId" = m."workspaceId"
    FROM "Membership" m
    WHERE sr."createdById" IS NOT NULL
      AND m."userId" = sr."createdById"
      AND m."isDefault" = TRUE
      AND sr."workspaceId" IS NULL;

    -- Fallback: any first membership if the user has no default flag set.
    UPDATE "ScheduledReport" sr
    SET "workspaceId" = (
      SELECT m."workspaceId" FROM "Membership" m
      WHERE m."userId" = sr."createdById"
      ORDER BY m."createdAt" ASC LIMIT 1
    )
    WHERE sr."createdById" IS NOT NULL
      AND sr."workspaceId" IS NULL;

    -- Last-resort fallback: system-root workspace (rows with no createdBy or an
    -- orphaned user record).
    UPDATE "ScheduledReport" sr
    SET "workspaceId" = (SELECT id FROM "Workspace" WHERE slug = 'system-root' LIMIT 1)
    WHERE sr."workspaceId" IS NULL;

    -- Guard: fail if any row still NULL (would break the NOT NULL constraint
    -- below and, more importantly, silently escape the workspace scope).
    IF EXISTS (SELECT 1 FROM "ScheduledReport" WHERE "workspaceId" IS NULL) THEN
      RAISE EXCEPTION 'C3 backfill left ScheduledReport rows with NULL workspaceId — inspect before retry';
    END IF;

    ALTER TABLE "ScheduledReport" ALTER COLUMN "workspaceId" SET NOT NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'ScheduledReport' AND constraint_name = 'ScheduledReport_workspaceId_fkey'
  ) THEN
    ALTER TABLE "ScheduledReport"
      ADD CONSTRAINT "ScheduledReport_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "Workspace"(id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "ScheduledReport_workspaceId_idx" ON "ScheduledReport"("workspaceId");
