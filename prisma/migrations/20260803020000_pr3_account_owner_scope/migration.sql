-- P8 Workspace Go-Live P-R3 (2026-08-02)
-- GoogleAdsAccount.ownerUserId (nullable) — user who first synced the account
-- (LPP token owner). Set on CREATE only by upsertEnvelope; re-sync never steals
-- ownership. Used by access.ts for MEMBER "own data" scope
-- (ownerUserId = self OR assignedEmployeeId = self.employee) + canViewTeam gate.
-- Additive + nullable → no backfill, no NOT NULL, no FK. Historical rows stay NULL.

ALTER TABLE "GoogleAdsAccount" ADD COLUMN IF NOT EXISTS "ownerUserId" INTEGER;

CREATE INDEX IF NOT EXISTS "GoogleAdsAccount_workspaceId_ownerUserId_idx"
  ON "GoogleAdsAccount"("workspaceId", "ownerUserId");
