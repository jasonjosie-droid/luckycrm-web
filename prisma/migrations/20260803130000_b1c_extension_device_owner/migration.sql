-- audit-batch-1 B1.c: ExtensionDevice tenant ownership (F-24 lift interim heuristic).
-- Additive nullable columns. Backfill best-effort from DeviceCommand.issuedBy
-- history (latest command → ownerUserId; user's default workspace → workspaceId).
-- Non-backfillable rows stay NULL — refactored code treats null as "unclaimed"
-- and requires SYSTEM to access.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'ExtensionDevice' AND column_name = 'ownerUserId'
  ) THEN
    ALTER TABLE "ExtensionDevice" ADD COLUMN "ownerUserId" INT;
    ALTER TABLE "ExtensionDevice" ADD COLUMN "workspaceId" INT;

    -- Backfill ownerUserId from the most recent DeviceCommand issuer.
    UPDATE "ExtensionDevice" d SET "ownerUserId" = (
      SELECT dc."issuedBy"
      FROM "DeviceCommand" dc
      WHERE dc."deviceId" = d."deviceId" AND dc."issuedBy" IS NOT NULL
      ORDER BY dc."issuedAt" DESC LIMIT 1
    ) WHERE d."ownerUserId" IS NULL;

    -- Backfill workspaceId from owner's default (or first) membership.
    UPDATE "ExtensionDevice" d SET "workspaceId" = (
      SELECT m."workspaceId"
      FROM "Membership" m
      WHERE m."userId" = d."ownerUserId"
      ORDER BY m."isDefault" DESC, m."createdAt" ASC LIMIT 1
    ) WHERE d."ownerUserId" IS NOT NULL AND d."workspaceId" IS NULL;
  END IF;
END $$;

-- FKs (idempotent).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'ExtensionDevice' AND constraint_name = 'ExtensionDevice_ownerUserId_fkey'
  ) THEN
    ALTER TABLE "ExtensionDevice"
      ADD CONSTRAINT "ExtensionDevice_ownerUserId_fkey"
      FOREIGN KEY ("ownerUserId") REFERENCES "User"(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'ExtensionDevice' AND constraint_name = 'ExtensionDevice_workspaceId_fkey'
  ) THEN
    ALTER TABLE "ExtensionDevice"
      ADD CONSTRAINT "ExtensionDevice_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "Workspace"(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "ExtensionDevice_ownerUserId_idx" ON "ExtensionDevice"("ownerUserId");
CREATE INDEX IF NOT EXISTS "ExtensionDevice_workspaceId_idx" ON "ExtensionDevice"("workspaceId");
