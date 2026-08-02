-- P-B.3b: scope commission data to workspaces. Backfill legacy NULL rows → MASTERMIND_ROOT.
--
-- Hazard: AffiliateOffer has @@unique([workspaceId, offerName]). Postgres treats NULLs as
-- DISTINCT in a unique index, so two NULL-workspace offers may legally share offerName
-- today. Collapsing NULL → a single root workspace would violate the unique. Fix:
-- NON-DESTRUCTIVELY disambiguate would-be-colliding names (suffix ' #<id>' on every row
-- but the lowest id in each duplicate group) BEFORE the backfill. No rows are deleted.
DO $$
DECLARE root_id INT;
BEGIN
  SELECT "id" INTO root_id FROM "Workspace" WHERE "slug" = 'mastermind-root';
  IF root_id IS NULL THEN
    RAISE EXCEPTION 'P-B.3b backfill failed: MASTERMIND_ROOT workspace not seeded';
  END IF;

  -- 1. Disambiguate duplicate offer names among NULL-workspace rows (statement snapshot
  --    compares original names, so the lowest id keeps its name; the rest get suffixed).
  UPDATE "AffiliateOffer" o
  SET "offerName" = o."offerName" || ' #' || o."id"
  WHERE o."workspaceId" IS NULL
    AND EXISTS (
      SELECT 1 FROM "AffiliateOffer" d
      WHERE d."workspaceId" IS NULL
        AND d."offerName" = o."offerName"
        AND d."id" < o."id"
    );

  -- 2. Backfill NULL → root.
  UPDATE "AffiliateOffer"  SET "workspaceId" = root_id WHERE "workspaceId" IS NULL;
  UPDATE "CommissionEntry" SET "workspaceId" = root_id WHERE "workspaceId" IS NULL;
END $$;
