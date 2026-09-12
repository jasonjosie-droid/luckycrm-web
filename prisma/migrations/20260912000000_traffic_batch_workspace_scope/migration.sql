-- K-TRAFFIC-V2-INTAKE-γ · D395 · MULTI-TENANT KEY pattern (D361/D386 extended).
-- Adds nullable workspaceId to TrafficBatch + backfills via oldest Membership row
-- per createdBy user. Orphan rows (users with 0 Membership) remain NULL; runtime
-- GET/POST filter naturally excludes them via `where: {workspaceId: <n>}`.
-- Master 4 will decide NOT NULL enforcement post-Deploy after prod backfill runs.

-- Phase A · add nullable column + index (safe on existing rows).
ALTER TABLE "TrafficBatch" ADD COLUMN "workspaceId" INTEGER;
CREATE INDEX "TrafficBatch_workspaceId_idx" ON "TrafficBatch"("workspaceId");

-- Phase B · backfill from oldest Membership (createdAt ASC, per D395 spec).
-- DISTINCT ON userId ORDER BY createdAt ASC yields the oldest membership row
-- for each user; that workspace is copied onto every TrafficBatch that user
-- created. If a user has no membership at all, no row is emitted and the
-- corresponding TrafficBatch keeps workspaceId = NULL (quarantine).
UPDATE "TrafficBatch" tb
SET "workspaceId" = m."workspaceId"
FROM (
  SELECT DISTINCT ON ("userId") "userId", "workspaceId", "createdAt"
  FROM "Membership"
  ORDER BY "userId", "createdAt" ASC
) m
WHERE tb."createdBy" = m."userId";
