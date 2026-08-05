-- L-4 accrual (2026-08-05, N2/N4) · CommissionEntry earned-month axis.
-- Additive columns — every row has nullable earnedMonth/receivedAt + default RECEIVED status.
-- Backfill of earnedMonth = month before entryDate happens in the V4 script
-- (scripts/backfill-commission-earned-month.mjs), not here — migration stays
-- data-safe so Docker apply doesn't touch content.
-- Rollback: ALTER TABLE "CommissionEntry" DROP COLUMN earnedMonth, receivedAt, status, backfilled;
--           DROP INDEX "CommissionEntry_workspaceId_earnedMonth_idx", "CommissionEntry_status_idx";

ALTER TABLE "CommissionEntry"
  ADD COLUMN IF NOT EXISTS "earnedMonth" VARCHAR(7),
  ADD COLUMN IF NOT EXISTS "receivedAt"  TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "status"      VARCHAR(16) NOT NULL DEFAULT 'RECEIVED',
  ADD COLUMN IF NOT EXISTS "backfilled"  BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "CommissionEntry_workspaceId_earnedMonth_idx"
  ON "CommissionEntry"("workspaceId","earnedMonth");

CREATE INDEX IF NOT EXISTS "CommissionEntry_status_idx"
  ON "CommissionEntry"("status");
