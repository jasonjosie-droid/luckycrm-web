// K-TRAFFIC-V2-INTAKE-γ · /api/traffic-batches workspace-scope guard.
// Source-truth pattern per kt-hf-ws-source.test.mjs precedent (repo convention).
// Route-handler behavior tests deferred to K-TESTING-DB-SCAFFOLD (Master 4 phán).
//
// §a  Import shape · resolveEffectiveWorkspaceId sourced from lookup module
// §b  GET · calls resolveEffectiveWorkspaceId(session) + 400 no-workspace + filter
// §c  POST · resolves wsId + creates with workspaceId (rejects null wsId)
// §d  DELETE · findFirst({id, workspaceId: wsId}) guard + 404 opaque body
// §e  CẤM · client-controlled workspaceId (body/query never binds to wsId)
// §f  clearAll SYSTEM branch untouched (§OVERRIDE-L)

import { readFileSync } from 'node:fs';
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

const src = readFileSync(
  join(ROOT, 'src/app/api/traffic-batches/route.ts'),
  'utf8',
);
const s = stripComments(src);

console.log('\n▶ §a. resolveEffectiveWorkspaceId imported from lookup module');

assert(
  /import\s*\{[^}]*\bresolveEffectiveWorkspaceId\b[^}]*\}\s*from\s*['"]@\/lib\/effective-workspace-lookup['"]/.test(s),
  '§a1 static import { resolveEffectiveWorkspaceId } from "@/lib/effective-workspace-lookup"',
);

// Total call count across GET/POST/DELETE = 3.
const totalCalls = (s.match(/\bresolveEffectiveWorkspaceId\s*\(/g) || []).length;
assert(
  totalCalls === 3,
  `§a2 resolveEffectiveWorkspaceId called exactly 3 times (GET · POST · DELETE) — actual ${totalCalls}`,
);

// Split by exported handler to attribute the 3 calls.
function slice(name) {
  const re = new RegExp(`export async function ${name}[\\s\\S]*?\\n\\}\\n`);
  const m = s.match(re);
  return m ? m[0] : '';
}

const getBody = slice('GET');
const postBody = slice('POST');
const delBody = slice('DELETE');

console.log('\n▶ §b. GET · resolves wsId · 400 no-workspace · filters by workspaceId');
assert(/\bresolveEffectiveWorkspaceId\s*\(\s*session/.test(getBody),
  '§b1 GET calls resolveEffectiveWorkspaceId(session)');
assert(/no-workspace/.test(getBody),
  '§b2 GET returns `no-workspace` error string for null wsId');
assert(/status:\s*400/.test(getBody),
  '§b3 GET returns HTTP 400 on no-workspace branch');
assert(/where:\s*\{\s*workspaceId:\s*wsId\s*\}/.test(getBody),
  '§b4 GET findMany filters `where: { workspaceId: wsId }`');

console.log('\n▶ §c. POST · resolves wsId · creates with workspaceId');
assert(/\bresolveEffectiveWorkspaceId\s*\(\s*session/.test(postBody),
  '§c1 POST calls resolveEffectiveWorkspaceId(session)');
assert(/no-workspace/.test(postBody),
  '§c2 POST returns `no-workspace` error string for null wsId');
assert(/workspaceId:\s*wsId/.test(postBody),
  '§c3 POST create sets `workspaceId: wsId` (server-authored)');

console.log('\n▶ §d. DELETE · workspace-guard findFirst + 404 opaque');
assert(/\bresolveEffectiveWorkspaceId\s*\(\s*session/.test(delBody),
  '§d1 DELETE calls resolveEffectiveWorkspaceId(session)');
assert(/prisma\.trafficBatch\.findFirst\s*\(\s*\{\s*where:\s*\{\s*id[\s\S]*?workspaceId:\s*wsId/.test(delBody),
  '§d2 DELETE findFirst({ id, workspaceId: wsId }) guard');
assert(/status:\s*404/.test(delBody),
  '§d3 DELETE returns 404 on ownership mismatch OR missing id');
assert(/error:\s*['"]not-found['"]/.test(delBody),
  '§d4 DELETE 404 body error string is `not-found` (opaque · no `not-in-your-workspace`)',
);
assert(!/not-in-your-workspace/.test(s),
  '§d5 no distinctive `not-in-your-workspace` string anywhere (§OVERRIDE-E)');

console.log('\n▶ §e. CẤM client-controlled workspaceId (§2.3 luật âm)');
// Neither request body nor query params ever populate workspaceId.
assert(!/body\??\.workspaceId/.test(s),
  '§e1 no `body.workspaceId` read');
assert(!/nextUrl\.searchParams\.get\(['"]workspaceId['"]\)/.test(s),
  '§e2 no query-param `workspaceId` read');
assert(!/searchParams\.get\(['"]workspaceId['"]\)/.test(s),
  '§e3 no `searchParams.get("workspaceId")` anywhere');

// HF-1 (D464 · Master 4 ruling 24/09): clearAll stays an elevated capability but is
// scoped to the caller's OWN workspace — the cross-tenant deleteMany({}) is gone.
console.log('\n▶ §f. clearAll elevated branch — own-workspace scoped (HF-1 · D464)');
assert(/session\?\.isElevated/.test(s),
  '§f1 elevated capability check `session?.isElevated` still present');
assert(!/prisma\.trafficBatch\.deleteMany\(\{\}\)/.test(s)
  && /deleteMany\(\{\s*where:\s*\{\s*workspaceId:\s*wsId\s*\}\s*\}\)/.test(s),
  '§f2 clearAll wipes ONLY the own workspace — no unscoped deleteMany({})');
assert(!/error:\s*['"]system-only['"]/.test(s) && /error:\s*['"]forbidden['"]/.test(s),
  '§f3 non-elevated caller gets a plain 403 `forbidden` (no `system-only` tell)');

console.log('\n▶ §g. Deferred behavior tests (§Off-prompt-disclosure)');
// This test is source-truth only per Master 4 phán (K-TESTING-DB-SCAFFOLD).
// Runtime wiring will be verified via Chrome MCP prod verify post-Deploy.
ok('§g1 route-handler behavior tests deferred — repo lacks ESM handler intercept scaffold');
ok('§g2 backfill DB test deferred — repo lacks in-memory Postgres scaffold');

console.log('');
console.log(`==================================`);
console.log(`  ${pass} pass / ${fail} fail`);
if (fail > 0) process.exit(1);
