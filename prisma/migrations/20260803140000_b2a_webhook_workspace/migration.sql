-- audit-batch-2 B2.a: Webhook per-tenant (lift F-14 interim SYSTEM-only).
-- All existing webhooks backfilled to system-root workspace (Khoa-owned).
-- Post-migration, non-SYSTEM ADMIN can manage own workspace's webhooks.

DO $$
DECLARE root_id INT;
BEGIN
  SELECT id INTO root_id FROM "Workspace" WHERE slug = 'system-root' LIMIT 1;
  IF root_id IS NULL THEN
    RAISE EXCEPTION 'system-root workspace not found — abort B2.a';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'Webhook' AND column_name = 'workspaceId'
  ) THEN
    ALTER TABLE "Webhook" ADD COLUMN "workspaceId" INT;
    EXECUTE format('UPDATE "Webhook" SET "workspaceId" = %L WHERE "workspaceId" IS NULL', root_id);
    ALTER TABLE "Webhook" ALTER COLUMN "workspaceId" SET NOT NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE table_name = 'Webhook' AND constraint_name = 'Webhook_workspaceId_fkey'
  ) THEN
    ALTER TABLE "Webhook"
      ADD CONSTRAINT "Webhook_workspaceId_fkey"
      FOREIGN KEY ("workspaceId") REFERENCES "Workspace"(id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "Webhook_workspaceId_idx" ON "Webhook"("workspaceId");
