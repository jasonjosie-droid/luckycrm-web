// K-TRAFFIC-V2-β · CRUD guard (2026-09-11) — source-truth over route.ts files.
// D386 mirror D361 AiKey · byte-for-byte rename + capability gate.
//
// Guard chain — 14 assertion:
//   M1 · GET /api/enrichment/keys — Promise.all([personal, received]) + requireSession
//   M2 · POST provider validated via ENRICHMENT_PROVIDERS whitelist
//   M3 · POST role gate via canOwnEnrichmentKey (403 refuse)
//   M4 · POST key.length >= 8 guard
//   M5 · POST label non-empty guard
//   M6 · GET includes granter select id/name/email (parity D361)
//   M7 · [id]/route.ts DELETE ownership check ownerUserId === session.sub
//   M8 · [id]/route.ts DELETE soft-revoke sets revokedAt: new Date()
//   M9 · [id]/route.ts PATCH label.slice(0, 80) cap
//   M10 · [id]/route.ts PATCH ownership check
//   M11 · both routes runtime = 'nodejs'
//   M12 · both routes import prisma from @/lib/db
//   M13 · CẤM leak identifier `aiKey` in β endpoint (rename triệt để)
//   M14 · CẤM env AI_KEY_ENC_SECRET / LP_AI_KEY_ENC_SECRET reference in β endpoint

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const ROUTE_LIST = join(ROOT, 'src/app/api/enrichment/keys/route.ts');
const ROUTE_ID = join(ROOT, 'src/app/api/enrichment/keys/[id]/route.ts');

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K-TRAFFIC-V2-β · KEY CRUD source-truth · 14 assertion');

const listSrc = readFileSync(ROUTE_LIST, 'utf8');
const idSrc = readFileSync(ROUTE_ID, 'utf8');

assert(
  /await requireSession\(\)[\s\S]*?Promise\.all\(\[[\s\S]*?enrichmentProviderKey\.findMany[\s\S]*?enrichmentProviderKeyGrant\.findMany/.test(listSrc),
  'M1 · GET Promise.all([personal, received]) + requireSession',
);
assert(
  /ENRICHMENT_PROVIDERS\.includes\(provider\)/.test(listSrc),
  'M2 · POST validates provider via ENRICHMENT_PROVIDERS whitelist',
);
assert(
  /canOwnEnrichmentKey\([^)]+\)/.test(listSrc) && /status:\s*403/.test(listSrc),
  'M3 · POST role gate via canOwnEnrichmentKey + 403 refuse',
);
assert(
  /key\.length\s*<\s*8/.test(listSrc),
  'M4 · POST key.length >= 8 guard',
);
assert(
  /'key \+ label required'|"key \+ label required"/.test(listSrc),
  'M5 · POST label non-empty guard (error message key + label required)',
);
assert(
  /granter:\s*\{\s*select:\s*\{\s*id:\s*true[\s\S]*?name:\s*true[\s\S]*?email:\s*true/.test(listSrc),
  'M6 · GET includes granter select id/name/email',
);
assert(
  /key\.ownerUserId\s*!==\s*session\.sub/.test(idSrc),
  'M7 · [id] DELETE ownership check ownerUserId !== session.sub',
);
assert(
  /data:\s*\{\s*revokedAt:\s*new Date\(\)/.test(idSrc),
  'M8 · [id] DELETE soft-revoke sets revokedAt: new Date()',
);
assert(
  /label\.slice\(0,\s*80\)/.test(idSrc),
  'M9 · [id] PATCH label.slice(0, 80) cap',
);
assert(
  (idSrc.match(/key\.ownerUserId\s*!==\s*session\.sub/g) || []).length >= 2,
  'M10 · [id] PATCH ownership check (2 occurrences: DELETE + PATCH)',
);
assert(
  /export const runtime\s*=\s*['"]nodejs['"]/.test(listSrc)
    && /export const runtime\s*=\s*['"]nodejs['"]/.test(idSrc),
  'M11 · both routes runtime = nodejs',
);
assert(
  /from\s+['"]@\/lib\/db['"]/.test(listSrc) && /from\s+['"]@\/lib\/db['"]/.test(idSrc),
  'M12 · both routes import prisma from @/lib/db',
);
assert(
  !/\baiKey\b/.test(listSrc) && !/\baiKey\b/.test(idSrc),
  'M13 · CẤM leak identifier aiKey in β endpoint (rename triệt để)',
);
assert(
  !/AI_KEY_ENC_SECRET|LP_AI_KEY_ENC_SECRET/.test(listSrc) && !/AI_KEY_ENC_SECRET|LP_AI_KEY_ENC_SECRET/.test(idSrc),
  'M14 · CẤM env AI_KEY_ENC_SECRET / LP_AI_KEY_ENC_SECRET in β endpoint',
);

console.log(`\n  ${pass} pass / ${fail} fail`);
