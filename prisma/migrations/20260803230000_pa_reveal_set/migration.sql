-- Phase A · Reveal-set columns for LPP sync visibility gating.
-- Purely ADDITIVE — nullable/defaulted, no NOT NULL, no drop, no rename.
-- Rollback safe: DROP COLUMN reverses without data loss (columns are metadata).

-- 1. sharedWorkspaces: Int[] default empty array.
ALTER TABLE "GoogleAdsAccount"
  ADD COLUMN IF NOT EXISTS "sharedWorkspaces" INTEGER[] NOT NULL DEFAULT '{}';

-- 2. closedAt: nullable DateTime — first-close timestamp.
ALTER TABLE "GoogleAdsAccount"
  ADD COLUMN IF NOT EXISTS "closedAt" TIMESTAMP(3);

-- 3. closedByUserId: nullable Int — first-close user.
ALTER TABLE "GoogleAdsAccount"
  ADD COLUMN IF NOT EXISTS "closedByUserId" INTEGER;

-- 4. GIN index for `sharedWorkspaces has X` query used by access.ts.
--    IF NOT EXISTS avoids failure on re-apply.
--    NOTE: for tables with >=100K rows, run CREATE INDEX CONCURRENTLY manually
--    OUTSIDE this migration (see PLAN §4.3 variant). Prisma migrate wraps in
--    transaction so CONCURRENTLY is not usable inside migration.sql directly.
CREATE INDEX IF NOT EXISTS "GoogleAdsAccount_sharedWorkspaces_gin_idx"
  ON "GoogleAdsAccount" USING GIN ("sharedWorkspaces");
