# Ads Scanner — extractedDomain index ops runbook

K-ADS-SCANNER-UX-EXTRACT · H4 · out-of-band index creation.

## Why out-of-band

`prisma/migrations/20260906000002_ads_scanner_extract_domain_index/migration.sql`
creates two indexes on `AdCreative`:

1. `AdCreative_extractedDomain_idx` on `(extractedDomain)`
2. `AdCreative_extract_pending_idx` partial on `(advertiserId, format) WHERE extractedDomain IS NULL AND imageUrl IS NOT NULL AND format IN ('image','video')`

Both use `CREATE INDEX CONCURRENTLY`. `CONCURRENTLY` cannot run inside a
transaction, so the migration ships with `-- prisma-migrate: no-transaction`.
On prod (`AdCreative` millions of rows) applying it inline via `prisma migrate deploy`
still risks `ACCESS EXCLUSIVE` lock if the connection pool serialises DDL.

## Deploy procedure

**Local dev** (small tables):

```sh
cd lucky-crm
npx prisma migrate dev
```

Fast enough to run inline.

**Prod** (SGP1 droplet):

1. Apply the ADD COLUMN migration first (transactional, metadata-only):

```sh
docker exec -it lkcrm-web sh -c "cd /app && npx prisma migrate deploy" \
  | tail -30
```

2. Then apply the CONCURRENTLY indexes manually via psql (no lock):

```sh
docker exec -it lkcrm-db psql -U lkcrm -d lkcrm \
  -f /migrations/20260906000002_ads_scanner_extract_domain_index/migration.sql
```

3. Watch progress from another shell (5–15 min for ~5M rows):

```sh
docker exec -it lkcrm-db psql -U lkcrm -d lkcrm \
  -c "SELECT phase, blocks_done, blocks_total FROM pg_stat_progress_create_index;"
```

4. Verify:

```sh
docker exec -it lkcrm-db psql -U lkcrm -d lkcrm \
  -c "SELECT indexname FROM pg_indexes WHERE tablename='AdCreative' \
      AND indexname LIKE 'AdCreative_extract%';"
```

Expect two rows.

## Rollback

```sql
DROP INDEX CONCURRENTLY IF EXISTS "AdCreative_extract_pending_idx";
DROP INDEX CONCURRENTLY IF EXISTS "AdCreative_extractedDomain_idx";
```
