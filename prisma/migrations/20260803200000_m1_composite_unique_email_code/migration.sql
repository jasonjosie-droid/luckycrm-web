-- M1 fix (2026-08-03): Employee.email and Project.code were globally-unique
-- singletons — a contractor working across 2 tenants (or 2 tenants coincidentally
-- picking the same project code) hit a Postgres P2002 unhandled 500 on create.
-- Scope both to per-workspace uniqueness: [workspaceId, x].
--
-- Migration strategy (mirrors pb3b_commission_workspace_backfill NULL-distinctness
-- defuse pattern):
--   1. If any legacy row is a genuine duplicate on the OLD global unique — that
--      row set was possible only when workspaceId was nullable (before P2.C
--      backfill). Both columns are now NOT NULL, so no NULL-distinctness hazard.
--      Still guard: RAISE if a real duplicate exists after backfill (shouldn't).
--   2. Drop the old global @unique index, add composite @@unique.
--   3. Idempotent: use IF EXISTS + DO $$ ... EXCEPTION for re-run safety.

-- ============ Employee.email ============
DO $$
DECLARE
  dup_count INT;
BEGIN
  -- Guard: any pair of Employees with same email in DIFFERENT workspaces is fine
  -- (that's what we're fixing). Two Employees with same email in the SAME
  -- workspace is a real duplicate — the composite unique would reject it.
  -- Fail loudly here BEFORE altering the index so we don't corrupt data.
  SELECT COUNT(*) INTO dup_count FROM (
    SELECT "workspaceId", LOWER(email) AS e, COUNT(*) AS c
    FROM "Employee"
    WHERE email IS NOT NULL
    GROUP BY "workspaceId", LOWER(email)
    HAVING COUNT(*) > 1
  ) t;
  IF dup_count > 0 THEN
    RAISE EXCEPTION 'M1: % Employee rows share the same email within a single workspace. Dedupe manually before re-running the migration.', dup_count;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE tablename = 'Employee' AND indexname = 'Employee_email_key'
  ) THEN
    ALTER TABLE "Employee" DROP CONSTRAINT IF EXISTS "Employee_email_key";
    DROP INDEX IF EXISTS "Employee_email_key";
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "Employee_workspaceId_email_key"
  ON "Employee" ("workspaceId", email) WHERE email IS NOT NULL;

-- ============ Project.code ============
DO $$
DECLARE
  dup_count INT;
BEGIN
  SELECT COUNT(*) INTO dup_count FROM (
    SELECT "workspaceId", code, COUNT(*) AS c
    FROM "Project"
    GROUP BY "workspaceId", code
    HAVING COUNT(*) > 1
  ) t;
  IF dup_count > 0 THEN
    RAISE EXCEPTION 'M1: % Project rows share the same code within a single workspace. Dedupe manually before re-running the migration.', dup_count;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE tablename = 'Project' AND indexname = 'Project_code_key'
  ) THEN
    ALTER TABLE "Project" DROP CONSTRAINT IF EXISTS "Project_code_key";
    DROP INDEX IF EXISTS "Project_code_key";
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "Project_workspaceId_code_key"
  ON "Project" ("workspaceId", code);
