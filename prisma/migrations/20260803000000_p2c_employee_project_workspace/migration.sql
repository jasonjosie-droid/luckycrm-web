-- P8 Workspace Go-Live P2.C (2026-08-03)
-- Employee.workspaceId + Project.workspaceId NOT NULL + FK + index.
-- Backfill NULL → MASTERMIND_ROOT workspace (per P2.a convention).

-- ─── Employee ───
UPDATE "Employee"
SET "workspaceId" = (SELECT "id" FROM "Workspace" WHERE "slug" = 'mastermind-root' LIMIT 1)
WHERE "workspaceId" IS NULL;

DO $$
DECLARE
  null_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO null_count FROM "Employee" WHERE "workspaceId" IS NULL;
  IF null_count > 0 THEN
    RAISE EXCEPTION 'P2.C Employee backfill failed: % rows still NULL', null_count;
  END IF;
END $$;

ALTER TABLE "Employee" ALTER COLUMN "workspaceId" SET NOT NULL;

DO $$
BEGIN
  ALTER TABLE "Employee"
    ADD CONSTRAINT "Employee_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "Employee_workspaceId_idx" ON "Employee"("workspaceId");

-- ─── Project ───
UPDATE "Project"
SET "workspaceId" = (SELECT "id" FROM "Workspace" WHERE "slug" = 'mastermind-root' LIMIT 1)
WHERE "workspaceId" IS NULL;

DO $$
DECLARE
  null_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO null_count FROM "Project" WHERE "workspaceId" IS NULL;
  IF null_count > 0 THEN
    RAISE EXCEPTION 'P2.C Project backfill failed: % rows still NULL', null_count;
  END IF;
END $$;

ALTER TABLE "Project" ALTER COLUMN "workspaceId" SET NOT NULL;

DO $$
BEGIN
  ALTER TABLE "Project"
    ADD CONSTRAINT "Project_workspaceId_fkey"
    FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "Project_workspaceId_idx" ON "Project"("workspaceId");
