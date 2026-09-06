-- K-ADS-SCANNER-UX-EXTRACT · CP-1 · H4 CONCURRENTLY split.
-- Apply this migration OUT-OF-BAND on prod via psql — CREATE INDEX CONCURRENTLY
-- cannot run inside a Prisma transaction and would ACCESS EXCLUSIVE lock AdCreative
-- (millions of rows) if attempted inline. See docs/ops/ads-scanner-index.md.
--
-- prisma-migrate: no-transaction

CREATE INDEX CONCURRENTLY IF NOT EXISTS "AdCreative_extractedDomain_idx"
  ON "AdCreative"("extractedDomain");

-- M19 · partial index tuned for eligibility scan — filters rows needing Vision extract.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "AdCreative_extract_pending_idx"
  ON "AdCreative"("advertiserId", "format")
  WHERE "extractedDomain" IS NULL
    AND "imageUrl" IS NOT NULL
    AND "format" IN ('image', 'video');
