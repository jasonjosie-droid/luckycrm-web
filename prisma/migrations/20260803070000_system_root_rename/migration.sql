-- P-F: neutralize the live root-workspace identity values so the source can drop the
-- old string entirely. Historical migrations (immutable) still created it under the
-- old slug; this renames the live row. Runs after every backfill that referenced the
-- old slug (all earlier timestamps), so those still resolve at their run time.
-- Idempotent: only touches the row still under the old slug.
UPDATE "Workspace"
SET "slug" = 'system-root', "name" = 'System'
WHERE "slug" = 'mastermind-root';
