// K-TRAFFIC-V2-β · CAPABILITY GATE guard (2026-09-11) — D394 · enrich-key-approve.
// Combined source-truth (registry.ts, defaults.ts, endpoints) + runtime (policy .mjs).
//
// Guard chain — 10 assertion:
//   M1 · registry.ts PERMISSIONS_FEATURES has 'enrich-key-approve'
//   M2 · registry.ts PERMISSION_META has 'enrich-key-approve' entry (group=features)
//   M3 · registry.ts PERMISSIONS_ALL total comment updated to 23
//   M4 · defaults.ts FOUNDER_DEFAULTS includes 'enrich-key-approve'
//   M5 · defaults.ts STAFF_DEFAULTS does NOT include 'enrich-key-approve'
//   M6 · defaults.ts LEADER_DEFAULTS does NOT include 'enrich-key-approve'
//   M7 · request/route.ts GET calls hasPermission('enrich-key-approve')
//   M8 · request/[id]/route.ts PATCH calls hasPermission('enrich-key-approve')
//   M9 · runtime · canOwnEnrichmentKey('STAFF') === false, canOwnEnrichmentKey('LEADER'/'FOUNDER'/'SYSTEM') === true
//   M10 · runtime · canGrantEnrichmentKey('SYSTEM') === false (bất biến cách ly)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canOwnEnrichmentKey, canGrantEnrichmentKey } from '../src/lib/enrichment/key-resolver-policy.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const REGISTRY = join(ROOT, 'src/lib/permissions/registry.ts');
const DEFAULTS = join(ROOT, 'src/lib/permissions/defaults.ts');
const REQ_LIST = join(ROOT, 'src/app/api/enrichment/keys/request/route.ts');
const REQ_ID = join(ROOT, 'src/app/api/enrichment/keys/request/[id]/route.ts');

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K-TRAFFIC-V2-β · CAPABILITY GATE · 10 assertion');

const registrySrc = readFileSync(REGISTRY, 'utf8');
const defaultsSrc = readFileSync(DEFAULTS, 'utf8');
const reqListSrc = readFileSync(REQ_LIST, 'utf8');
const reqIdSrc = readFileSync(REQ_ID, 'utf8');

// Extract PERMISSIONS_FEATURES array.
const featuresBlock = registrySrc.match(/export const PERMISSIONS_FEATURES\s*=\s*\[([\s\S]*?)\]\s*as const/);
const featureKeys = featuresBlock ? [...featuresBlock[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]) : [];
assert(
  featureKeys.includes('enrich-key-approve'),
  `M1 · PERMISSIONS_FEATURES chứa 'enrich-key-approve' (got: ${featureKeys.join(',')})`,
);
assert(
  /'enrich-key-approve':\s*\{\s*key:\s*['"]enrich-key-approve['"][\s\S]*?group:\s*['"]features['"]/.test(registrySrc),
  'M2 · PERMISSION_META có entry enrich-key-approve · group=features',
);
assert(
  /\/\/\s*23 total/.test(registrySrc),
  'M3 · PERMISSIONS_ALL comment updated to 23 total',
);

// FOUNDER_DEFAULTS block.
const founderBlock = defaultsSrc.match(/FOUNDER_DEFAULTS[^=]*=\s*\[([\s\S]*?)\]\s*as const/);
const founderKeys = founderBlock ? [...founderBlock[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]) : [];
assert(
  founderKeys.includes('enrich-key-approve'),
  `M4 · FOUNDER_DEFAULTS chứa enrich-key-approve (got ${founderKeys.length} keys)`,
);
// STAFF_DEFAULTS block.
const staffBlock = defaultsSrc.match(/STAFF_DEFAULTS[^=]*=\s*\[([\s\S]*?)\]\s*as const/);
const staffKeys = staffBlock ? [...staffBlock[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]) : [];
assert(
  !staffKeys.includes('enrich-key-approve'),
  'M5 · STAFF_DEFAULTS KHÔNG chứa enrich-key-approve',
);
// LEADER_DEFAULTS block.
const leaderBlock = defaultsSrc.match(/LEADER_DEFAULTS[^=]*=\s*\[([\s\S]*?)\]\s*as const/);
const leaderKeys = leaderBlock ? [...leaderBlock[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]) : [];
assert(
  !leaderKeys.includes('enrich-key-approve'),
  'M6 · LEADER_DEFAULTS KHÔNG chứa enrich-key-approve (D394 · Leader phải được Founder tick riêng)',
);
assert(
  /hasPermission\(session,\s*['"]enrich-key-approve['"]\)/.test(reqListSrc),
  'M7 · request/route.ts (GET) calls hasPermission(enrich-key-approve)',
);
assert(
  /hasPermission\(session,\s*['"]enrich-key-approve['"]\)/.test(reqIdSrc),
  'M8 · request/[id]/route.ts (PATCH) calls hasPermission(enrich-key-approve)',
);

// Runtime hành vi · pure fn (policy sidecar .mjs).
assert(
  canOwnEnrichmentKey('STAFF') === false
    && canOwnEnrichmentKey('LEADER') === true
    && canOwnEnrichmentKey('FOUNDER') === true
    && canOwnEnrichmentKey('SYSTEM') === false,
  'M9 · canOwnEnrichmentKey · STAFF=false · LEADER/FOUNDER=true · SYSTEM=false (D458 Block 2b: SYSTEM gỡ khỏi rank · elevated own-key qua vai FOUNDER thật)',
);
assert(
  canGrantEnrichmentKey('SYSTEM') === false
    && canGrantEnrichmentKey('FOUNDER') === true
    && canGrantEnrichmentKey('LEADER') === true
    && canGrantEnrichmentKey('STAFF') === false,
  'M10 · canGrantEnrichmentKey · SYSTEM=false (bất biến cách ly) · FOUNDER/LEADER=true · STAFF=false',
);

console.log(`\n  ${pass} pass / ${fail} fail`);
