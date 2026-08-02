-- P8 Workspace Go-Live P-B.3 (2026-08-02)
-- Treasury tenant-tag backfill (decision: workspaceId scopes to the owning workspace).
-- Existing rows with NULL workspaceId → MASTERMIND_ROOT (safe default; mastermind
-- sees them). New rows are tagged with the active workspace at write time.
-- Column stays nullable (write path always sets it now); backfill removes NULLs so
-- the db.ts scope extension won't hide any row.

DO $$
DECLARE root_id INTEGER;
BEGIN
  SELECT "id" INTO root_id FROM "Workspace" WHERE "slug" = 'mastermind-root' LIMIT 1;
  IF root_id IS NULL THEN
    RAISE EXCEPTION 'P-B.3 backfill failed: MASTERMIND_ROOT workspace not seeded';
  END IF;

  UPDATE "FundContribution" SET "workspaceId" = root_id WHERE "workspaceId" IS NULL;
  UPDATE "Expense"          SET "workspaceId" = root_id WHERE "workspaceId" IS NULL;
  UPDATE "CampaignTopup"    SET "workspaceId" = root_id WHERE "workspaceId" IS NULL;
  UPDATE "PrepaidCard"      SET "workspaceId" = root_id WHERE "workspaceId" IS NULL;
END $$;
