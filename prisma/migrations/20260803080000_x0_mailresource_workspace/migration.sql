-- go-live-3f X0: MailResource.workspaceId — cross-tenant leak fix (G1).
-- Additive: ADD COLUMN nullable → backfill SYSTEM_ROOT → NOT NULL + FK + index.

DO $$
DECLARE root_id INT;
BEGIN
  SELECT id INTO root_id FROM "Workspace" WHERE slug = 'system-root' LIMIT 1;
  IF root_id IS NULL THEN
    RAISE EXCEPTION 'system-root workspace not found — abort X0';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'MailResource' AND column_name = 'workspaceId'
  ) THEN
    ALTER TABLE "MailResource" ADD COLUMN "workspaceId" INT;
    EXECUTE format('UPDATE "MailResource" SET "workspaceId" = %L WHERE "workspaceId" IS NULL', root_id);
    ALTER TABLE "MailResource" ALTER COLUMN "workspaceId" SET NOT NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'MailResource' AND constraint_name = 'MailResource_workspaceId_fkey'
  ) THEN
    ALTER TABLE "MailResource"
      ADD CONSTRAINT "MailResource_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "Workspace"(id) ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "MailResource_workspaceId_idx" ON "MailResource"("workspaceId");
