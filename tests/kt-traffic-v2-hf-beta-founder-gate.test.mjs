// K-TRAFFIC-V2-HF-β · β-03 · Founder-gate 403 fix source-truth + runtime.
//
// Root cause: permissions/server.ts:76-91 (§HF-GRANT-MODEL V1 · D183·D184)
// reads Permission rows only, does NOT union with ROLE_DEFAULT_GRANTS. The D394
// FOUNDER seed at defaults.ts:109 fires only on membership creation/reset — not
// backfilled to pre-D394 memberships. Fix: FOUNDER role bypass for the
// enrich-key-approve capability check in both request/route.ts (GET) and
// request/[id]/route.ts (PATCH).
//
// D264 · strip comment lines before source-matching literal strings.
//
// Guard chain — 14 assertion:
//   M1  · GET route retains hasWsRole('LEADER') first gate (bậc-thang preserved)
//   M2  · GET route computes isFounderRole via hasWsRole(session, 'FOUNDER')
//   M3  · GET route grantedApprove = isFounderRole || hasPermission('enrich-key-approve')
//   M4  · GET route still calls hasPermission('enrich-key-approve') (for LEADER path)
//   M5  · PATCH route retains hasWsRole('LEADER') first gate
//   M6  · PATCH route computes isFounderRole
//   M7  · PATCH route grantedApprove = isFounderRole || hasPermission(...)
//   M8  · PATCH route still calls hasPermission (for LEADER path)
//   M9  · runtime · hasAtLeastRank('FOUNDER', 'LEADER') === true (D95 confirmed)
//   M10 · runtime · hasAtLeastRank('LEADER', 'FOUNDER') === false
//   M11 · runtime · hasAtLeastRank('STAFF', 'LEADER') === false
//   M12 · defaults.ts FOUNDER_DEFAULTS still seeds enrich-key-approve (D394 preserved)
//   M13 · defaults.ts LEADER_DEFAULTS still does NOT include enrich-key-approve (D394 preserved)
//   M14 · GET route STILL rejects 'STAFF' via canApprove === false path (forbidden not forbidden-no-capability)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasAtLeastRank } from '../src/lib/role-rank.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const REQ_GET = join(ROOT, 'src/app/api/enrichment/keys/request/route.ts');
const REQ_PATCH = join(ROOT, 'src/app/api/enrichment/keys/request/[id]/route.ts');
const DEFAULTS = join(ROOT, 'src/lib/permissions/defaults.ts');

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

function stripComments(src) {
  return src
    .split('\n')
    .filter((ln) => !/^\s*(\/\/|\/\*|\*|\*\/)/.test(ln))
    .join('\n');
}

console.log('\n▶ kt/K-TRAFFIC-V2-HF-β · β-03 · FOUNDER GATE 403 FIX · 14 assertion');

const getSrc = stripComments(readFileSync(REQ_GET, 'utf8'));
const patchSrc = stripComments(readFileSync(REQ_PATCH, 'utf8'));
const defaultsSrc = readFileSync(DEFAULTS, 'utf8');

assert(
  /hasWsRole\(session,\s*['"]LEADER['"]\)/.test(getSrc),
  'M1 · GET · retains hasWsRole(LEADER) first gate',
);
assert(
  /isFounderRole\s*=\s*await\s+hasWsRole\(session,\s*['"]FOUNDER['"]\)/.test(getSrc),
  'M2 · GET · computes isFounderRole via hasWsRole(FOUNDER)',
);
assert(
  /grantedApprove\s*=\s*isFounderRole\s*\|\|\s*await\s+hasPermission\(session,\s*['"]enrich-key-approve['"]\)/.test(getSrc),
  'M3 · GET · grantedApprove = isFounderRole || hasPermission(enrich-key-approve)',
);
assert(
  /hasPermission\(session,\s*['"]enrich-key-approve['"]\)/.test(getSrc),
  'M4 · GET · still calls hasPermission(enrich-key-approve) (LEADER path)',
);
assert(
  /hasWsRole\(session,\s*['"]LEADER['"]\)/.test(patchSrc),
  'M5 · PATCH · retains hasWsRole(LEADER) first gate',
);
assert(
  /isFounderRole\s*=\s*await\s+hasWsRole\(session,\s*['"]FOUNDER['"]\)/.test(patchSrc),
  'M6 · PATCH · computes isFounderRole via hasWsRole(FOUNDER)',
);
assert(
  /grantedApprove\s*=\s*isFounderRole\s*\|\|\s*await\s+hasPermission\(session,\s*['"]enrich-key-approve['"]\)/.test(patchSrc),
  'M7 · PATCH · grantedApprove = isFounderRole || hasPermission(enrich-key-approve)',
);
assert(
  /hasPermission\(session,\s*['"]enrich-key-approve['"]\)/.test(patchSrc),
  'M8 · PATCH · still calls hasPermission(enrich-key-approve) (LEADER path)',
);
assert(
  hasAtLeastRank('FOUNDER', 'LEADER') === true,
  'M9 · runtime · hasAtLeastRank(FOUNDER, LEADER) === true (D95 confirmed)',
);
assert(
  hasAtLeastRank('LEADER', 'FOUNDER') === false,
  'M10 · runtime · hasAtLeastRank(LEADER, FOUNDER) === false',
);
assert(
  hasAtLeastRank('STAFF', 'LEADER') === false,
  'M11 · runtime · hasAtLeastRank(STAFF, LEADER) === false',
);
const founderBlock = defaultsSrc.match(/FOUNDER_DEFAULTS[^=]*=\s*\[([\s\S]*?)\]\s*as const/);
const founderKeys = founderBlock ? [...founderBlock[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]) : [];
assert(
  founderKeys.includes('enrich-key-approve'),
  'M12 · defaults.ts FOUNDER_DEFAULTS still seeds enrich-key-approve (D394 preserved)',
);
const leaderBlock = defaultsSrc.match(/LEADER_DEFAULTS[^=]*=\s*\[([\s\S]*?)\]\s*as const/);
const leaderKeys = leaderBlock ? [...leaderBlock[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]) : [];
assert(
  !leaderKeys.includes('enrich-key-approve'),
  'M13 · defaults.ts LEADER_DEFAULTS does NOT include enrich-key-approve (D394 preserved)',
);
assert(
  /if\s*\(!canApprove\)\s*return[^;]*['"]forbidden['"][\s\S]*?status:\s*403/.test(getSrc),
  'M14 · GET · STAFF path still returns error:forbidden (status 403) before capability check',
);

console.log(`\n  ${pass} pass / ${fail} fail`);
