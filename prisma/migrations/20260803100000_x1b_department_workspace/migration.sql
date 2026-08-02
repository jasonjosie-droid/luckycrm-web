-- go-live-3f X1b: Department per-workspace.
-- Backfill workspaceId từ employee majority hoặc system-root fallback.
-- Dedup collision (workspaceId, name/code) bằng suffix -legacy-<id> để không mất data.
-- Drop global unique(name), unique(code) → composite (workspaceId, name/code).

DO $$
DECLARE root_id INT;
BEGIN
  SELECT id INTO root_id FROM "Workspace" WHERE slug = 'system-root' LIMIT 1;
  IF root_id IS NULL THEN
    RAISE EXCEPTION 'system-root workspace not found — abort X1b';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'Department' AND column_name = 'workspaceId'
  ) THEN
    ALTER TABLE "Department" ADD COLUMN "workspaceId" INT;

    -- Backfill: majority-vote via employee.workspaceId; fallback root.
    UPDATE "Department" d SET "workspaceId" = COALESCE(
      (
        SELECT e."workspaceId"
        FROM "Employee" e
        WHERE e."departmentId" = d.id
        GROUP BY e."workspaceId"
        ORDER BY COUNT(*) DESC
        LIMIT 1
      ),
      root_id
    );

    ALTER TABLE "Department" ALTER COLUMN "workspaceId" SET NOT NULL;
  END IF;
END $$;

-- FK (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'Department' AND constraint_name = 'Department_workspaceId_fkey'
  ) THEN
    ALTER TABLE "Department"
      ADD CONSTRAINT "Department_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "Workspace"(id) ON DELETE CASCADE;
  END IF;
END $$;

-- Dedup collision within same workspace BEFORE creating composite unique.
UPDATE "Department" SET name = name || '-legacy-' || id::text
  WHERE id IN (
    SELECT id FROM (
      SELECT id, ROW_NUMBER() OVER (
        PARTITION BY "workspaceId", name ORDER BY id
      ) AS rn FROM "Department"
    ) t WHERE t.rn > 1
  );
UPDATE "Department" SET code = code || '-legacy-' || id::text
  WHERE id IN (
    SELECT id FROM (
      SELECT id, ROW_NUMBER() OVER (
        PARTITION BY "workspaceId", code ORDER BY id
      ) AS rn FROM "Department"
    ) t WHERE t.rn > 1
  );

-- Drop old global uniques (Prisma default names).
ALTER TABLE "Department" DROP CONSTRAINT IF EXISTS "Department_name_key";
ALTER TABLE "Department" DROP CONSTRAINT IF EXISTS "Department_code_key";
DROP INDEX IF EXISTS "Department_name_key";
DROP INDEX IF EXISTS "Department_code_key";

-- Composite uniques + index.
CREATE UNIQUE INDEX IF NOT EXISTS "Department_workspaceId_name_key" ON "Department"("workspaceId", name);
CREATE UNIQUE INDEX IF NOT EXISTS "Department_workspaceId_code_key" ON "Department"("workspaceId", code);
CREATE INDEX IF NOT EXISTS "Department_workspaceId_idx" ON "Department"("workspaceId");
