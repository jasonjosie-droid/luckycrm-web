// K-TRAFFIC-V2-β · IDEMPOTENT guard (2026-09-11) — partial unique + dedup code path.
//
// Guard chain — 8 assertion:
//   M1 · migration.sql defines partial unique index WHERE status = 'PENDING'
//   M2 · partial unique index columns (requesterId, provider)
//   M3 · migration.sql creates 4 tables (EnrichmentProviderKey*)
//   M4 · migration.sql TRUNCATE TrafficSnapshot present
//   M5 · POST request findFirst PENDING dedup check present
//   M6 · POST request race handler re-reads via findFirst inside try/catch
//   M7 · dedup response returns { ok: true, ...dedup: true }
//   M8 · Prisma schema mirrors indexes (workspaceId, status) + (requesterId, status)

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const MIGRATIONS_DIR = join(ROOT, 'prisma/migrations');
const REQ_LIST = join(ROOT, 'src/app/api/enrichment/keys/request/route.ts');
const SCHEMA = join(ROOT, 'prisma/schema.prisma');

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K-TRAFFIC-V2-β · IDEMPOTENT · 8 assertion');

// Locate the β migration directory (name starts with the timestamp + slug).
const dirs = readdirSync(MIGRATIONS_DIR).filter((d) => /_k_traffic_v2_beta_enrichment_provider_key$/.test(d));
assert(dirs.length === 1, `M0 · exactly 1 migration dir *_k_traffic_v2_beta_enrichment_provider_key found (got ${dirs.length})`);
const migPath = dirs.length ? join(MIGRATIONS_DIR, dirs[0], 'migration.sql') : '';
const migSrc = dirs.length ? readFileSync(migPath, 'utf8') : '';

assert(
  /CREATE UNIQUE INDEX[\s\S]*?"EnrichmentProviderKeyRequest_pending_unique_idx"[\s\S]*?WHERE\s+"status"\s*=\s*'PENDING'/.test(migSrc),
  'M1 · migration.sql · partial unique index WHERE status = PENDING',
);
assert(
  /"EnrichmentProviderKeyRequest_pending_unique_idx"[\s\S]*?\("requesterId",\s*"provider"\)/.test(migSrc),
  'M2 · partial unique index columns (requesterId, provider)',
);
const tableCount = (migSrc.match(/CREATE TABLE "EnrichmentProviderKey/g) || []).length;
assert(tableCount === 4, `M3 · 4 CREATE TABLE for EnrichmentProviderKey* (got ${tableCount})`);
assert(
  /TRUNCATE TABLE "TrafficSnapshot"/.test(migSrc),
  'M4 · migration.sql · TRUNCATE TrafficSnapshot present',
);

const reqSrc = readFileSync(REQ_LIST, 'utf8');
assert(
  /prisma\.enrichmentProviderKeyRequest\.findFirst\(\{[\s\S]*?status:\s*['"]PENDING['"]/.test(reqSrc),
  'M5 · POST dedup findFirst PENDING check',
);
assert(
  /try\s*\{[\s\S]*?enrichmentProviderKeyRequest\.create[\s\S]*?catch\s*\([\s\S]*?enrichmentProviderKeyRequest\.findFirst/.test(reqSrc),
  'M6 · POST race handler · try/catch with re-read findFirst',
);
assert(
  /dedup:\s*true/.test(reqSrc),
  'M7 · POST dedup response { ok:true, ...dedup:true }',
);

const schemaSrc = readFileSync(SCHEMA, 'utf8');
assert(
  /model EnrichmentProviderKeyRequest\s*\{[\s\S]*?@@index\(\[workspaceId,\s*status\]\)[\s\S]*?@@index\(\[requesterId,\s*status\]\)[\s\S]*?\}/.test(schemaSrc),
  'M8 · Prisma schema · EnrichmentProviderKeyRequest has (workspaceId,status) + (requesterId,status) indexes',
);

console.log(`\n  ${pass} pass / ${fail} fail`);
