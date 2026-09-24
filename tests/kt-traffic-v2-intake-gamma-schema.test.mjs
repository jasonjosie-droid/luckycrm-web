// K-TRAFFIC-V2-INTAKE-γ · schema + migration source-truth guard.
// D395 · MULTI-TENANT KEY pattern (D361/D386 extended) applied to TrafficBatch.
//
// Guard shape follows kt-hf-ws-source.test.mjs precedent: reads landed files
// at HEAD and asserts the shape claims in EXECUTOR_PROMPT-γ + AMENDMENT_γ.
//
// §a  Prisma schema — TrafficBatch has workspaceId Int? + @@index([workspaceId])
// §b  Migration — nullable ALTER + backfill via oldest Membership subquery
// §c  TODO comment matches AMENDMENT_γ §OVERRIDE-D exact wording
// §d  clearAll SYSTEM branch FROZEN (§OVERRIDE-L)

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const assert = (cond, msg) => (cond ? ok(msg) : bad(msg));

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

const schema = readFileSync(join(ROOT, 'prisma/schema.prisma'), 'utf8');

console.log('\n▶ §a. Prisma schema · TrafficBatch has workspaceId + @@index');

// Grab the TrafficBatch block.
const trafficBatchMatch = schema.match(/model TrafficBatch\s*\{[\s\S]*?\n\}/);
assert(!!trafficBatchMatch, '§a1 model TrafficBatch block exists');
const tbBlock = trafficBatchMatch ? trafficBatchMatch[0] : '';

assert(/\bworkspaceId\s+Int\?/.test(tbBlock),
  '§a2 workspaceId is Int? (nullable per §OVERRIDE-D)');

assert(/@@index\(\[workspaceId\]\)/.test(tbBlock),
  '§a3 @@index([workspaceId]) declared on TrafficBatch');

// §c · TODO comment · exact §OVERRIDE-D wording.
console.log('\n▶ §c. TODO comment matches §OVERRIDE-D');
assert(
  tbBlock.includes(
    'TODO(D395): tighten to NOT NULL after prod orphan cleanup — separate future kỳ.',
  ),
  '§c1 TODO(D395) comment present with exact §OVERRIDE-D wording',
);

// §b · migration.sql
console.log('\n▶ §b. Migration · nullable column + backfill subquery');

const migRoot = join(ROOT, 'prisma/migrations');
const migDirs = readdirSync(migRoot)
  .filter((d) => statSync(join(migRoot, d)).isDirectory())
  .filter((d) => d.endsWith('_traffic_batch_workspace_scope'));

assert(migDirs.length === 1,
  `§b1 exactly one *_traffic_batch_workspace_scope migration folder (found ${migDirs.length})`);

let migSql = '';
if (migDirs.length === 1) {
  migSql = readFileSync(join(migRoot, migDirs[0], 'migration.sql'), 'utf8');
}

assert(/ALTER TABLE\s+"TrafficBatch"\s+ADD COLUMN\s+"workspaceId"\s+INTEGER\b/.test(migSql),
  '§b2 ALTER TABLE ... ADD COLUMN "workspaceId" INTEGER (nullable · no NOT NULL clause)');

assert(!/ADD COLUMN\s+"workspaceId"\s+INTEGER\s+NOT NULL/i.test(migSql),
  '§b3 column added WITHOUT NOT NULL (nullable per §OVERRIDE-D)');

assert(/CREATE INDEX\s+"TrafficBatch_workspaceId_idx"\s+ON\s+"TrafficBatch"\("workspaceId"\)/.test(migSql),
  '§b4 index CREATE INDEX TrafficBatch_workspaceId_idx present');

assert(/UPDATE\s+"TrafficBatch"/.test(migSql),
  '§b5 UPDATE "TrafficBatch" backfill statement present');

assert(/DISTINCT ON\s*\(\s*"userId"\s*\)/.test(migSql),
  '§b6 DISTINCT ON ("userId") subquery (oldest-per-user selector)');

assert(/ORDER BY\s+"userId",\s+"createdAt"\s+ASC/.test(migSql),
  '§b7 ORDER BY "userId", "createdAt" ASC (oldest wins per D395)');

assert(/FROM\s+"Membership"/.test(migSql),
  '§b8 Membership table joined in backfill subquery');

// No migration.mjs · §OVERRIDE-D bans optional TS backfill file.
console.log('\n▶ §b(x). No migration.mjs (§OVERRIDE-D)');
if (migDirs.length === 1) {
  const files = readdirSync(join(migRoot, migDirs[0]));
  assert(!files.includes('migration.mjs'),
    '§b9 migration folder contains NO migration.mjs (§OVERRIDE-D)');
}

// §d · clearAll elevated branch — HF-1 (D464 · Master 4 ruling 24/09): the wipe stays an
// elevated capability but is scoped to the caller's OWN workspace (was deleteMany({})
// across every tenant); the 'system-only' error string became a plain 'forbidden'.
console.log('\n▶ §d. clearAll elevated branch — own-workspace scoped (HF-1 · D464)');
const routeSrc = readFileSync(
  join(ROOT, 'src/app/api/traffic-batches/route.ts'),
  'utf8',
);
const routeStripped = stripComments(routeSrc);

assert(/session\?\.isElevated/.test(routeStripped),
  '§d1 elevated capability gate `session?.isElevated` still present in route.ts');
assert(!/prisma\.trafficBatch\.deleteMany\(\{\}\)/.test(routeStripped)
  && /prisma\.trafficBatch\.deleteMany\(\{\s*where:\s*\{\s*workspaceId:\s*wsId\s*\}\s*\}\)/.test(routeStripped),
  '§d2 clearAll wipes ONLY the own workspace — no unscoped deleteMany({}) (HF-1 · D464)');
assert(!/system-only/.test(routeStripped),
  '§d3 no `system-only` error string (SYSTEM tier gone · D458)');

console.log('');
console.log(`==================================`);
console.log(`  ${pass} pass / ${fail} fail`);
if (fail > 0) process.exit(1);
