-- M2 fix (2026-08-03): AnomalyBaseline.accountId + AnomalyDetection.accountId
-- were bare INT columns with no FK constraint to GoogleAdsAccount. Deleting a
-- GoogleAdsAccount left orphan anomaly rows forever (wipe-mockup.mjs works
-- around this with manual deleteMany calls). Add real FK with cascade.
--
-- Migration strategy:
--   1. Delete orphan rows FIRST (accountId not pointing to any GoogleAdsAccount).
--      Idempotent — no-op on clean DB, cleanup on legacy prod state.
--   2. Add FK constraint with onDelete: Cascade — anomaly is derived/computed
--      data; if the source account goes away, the anomaly is meaningless.
--   3. Guard both steps with DO $$ EXCEPTION so re-runs are safe.

-- Cleanup orphans (safe: derived data)
DELETE FROM "AnomalyBaseline"
  WHERE "accountId" NOT IN (SELECT id FROM "GoogleAdsAccount");
DELETE FROM "AnomalyDetection"
  WHERE "accountId" NOT IN (SELECT id FROM "GoogleAdsAccount");

-- AnomalyBaseline FK
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'AnomalyBaseline' AND constraint_name = 'AnomalyBaseline_accountId_fkey'
  ) THEN
    ALTER TABLE "AnomalyBaseline"
      ADD CONSTRAINT "AnomalyBaseline_accountId_fkey"
      FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"(id) ON DELETE CASCADE;
  END IF;
END $$;

-- AnomalyDetection FK
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'AnomalyDetection' AND constraint_name = 'AnomalyDetection_accountId_fkey'
  ) THEN
    ALTER TABLE "AnomalyDetection"
      ADD CONSTRAINT "AnomalyDetection_accountId_fkey"
      FOREIGN KEY ("accountId") REFERENCES "GoogleAdsAccount"(id) ON DELETE CASCADE;
  END IF;
END $$;
