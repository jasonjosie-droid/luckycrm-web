-- go-live-3f X1c: Employee ↔ User 1:1 → 1:N per-workspace.
-- Reason: Q_B chốt — founder ở N ws phải có N HR profile (Employee/payroll/
-- attendance riêng). User.employeeId @unique block điều này.
--
-- Destructive: drop User.employeeId column. Rollback SQL trong PLAN.md §3 X1c.
-- Rollback CHỈ safe khi chưa có user nào tồn tại ở >1 workspace (chưa multi-Employee).

DO $$
BEGIN
  -- 1. Add Employee.userId nullable.
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'Employee' AND column_name = 'userId'
  ) THEN
    ALTER TABLE "Employee" ADD COLUMN "userId" INT;

    -- 2. Backfill từ User.employeeId (1:1 hiện tại).
    UPDATE "Employee" e
    SET "userId" = u.id
    FROM "User" u
    WHERE u."employeeId" = e.id
      AND e."userId" IS NULL;
  END IF;
END $$;

-- 3. FK Employee.userId → User.id (idempotent).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'Employee' AND constraint_name = 'Employee_userId_fkey'
  ) THEN
    ALTER TABLE "Employee"
      ADD CONSTRAINT "Employee_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 4. Composite unique — 1 User = 1 Employee per workspace.
CREATE UNIQUE INDEX IF NOT EXISTS "Employee_workspaceId_userId_key"
  ON "Employee"("workspaceId", "userId")
  WHERE "userId" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "Employee_userId_idx" ON "Employee"("userId");

-- 5. Drop User.employeeId FK + unique index + column.
ALTER TABLE "User" DROP CONSTRAINT IF EXISTS "User_employeeId_fkey";
DROP INDEX IF EXISTS "User_employeeId_key";
ALTER TABLE "User" DROP COLUMN IF EXISTS "employeeId";
