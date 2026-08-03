-- audit-batch-2 B2.b: TelegramConfig per-tenant (lift F-15 project-relation join).
-- Semantic:
--   workspaceId != null → per-tenant config (Founder-managed)
--   workspaceId  = null → global config (SYSTEM only — DEFAULT broadcast, SECURITY alerts)
-- Backfill: configs with projectId set → workspaceId = project.workspaceId.
-- Configs with projectId null (DEFAULT/SECURITY) → keep workspaceId null.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'TelegramConfig' AND column_name = 'workspaceId'
  ) THEN
    ALTER TABLE "TelegramConfig" ADD COLUMN "workspaceId" INT;

    -- Backfill from linked project.
    UPDATE "TelegramConfig" c
    SET "workspaceId" = p."workspaceId"
    FROM "Project" p
    WHERE c."projectId" = p.id AND c."workspaceId" IS NULL;
    -- Configs with projectId null → workspaceId stays null (global SYSTEM configs).
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'TelegramConfig' AND constraint_name = 'TelegramConfig_workspaceId_fkey'
  ) THEN
    ALTER TABLE "TelegramConfig"
      ADD CONSTRAINT "TelegramConfig_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "Workspace"(id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "TelegramConfig_workspaceId_idx" ON "TelegramConfig"("workspaceId");
