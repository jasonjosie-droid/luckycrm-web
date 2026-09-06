-- K-ADS-SCANNER-UX-EXTRACT · CP-1 · D358 + D362
-- Add extract-domain fields + Preview parity intrinsic dims to AdCreative.
-- ADD COLUMN is metadata-only on PG11+ ⇒ no table rewrite even on millions of rows.
-- Index creation split to 20260906000002 so this migration stays inside a transaction.

ALTER TABLE "AdCreative"
  ADD COLUMN "extractedDomain"      TEXT,
  ADD COLUMN "domainSource"         VARCHAR(32),
  ADD COLUMN "domainExtractedAt"    TIMESTAMP(3),
  ADD COLUMN "domainExtractedModel" VARCHAR(64),
  ADD COLUMN "previewWidth"         INTEGER,
  ADD COLUMN "previewHeight"        INTEGER;
