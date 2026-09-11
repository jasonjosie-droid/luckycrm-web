// K-TRAFFIC-V2-β · REQUEST FLOW guard (2026-09-11) — source-truth over request/route.ts + [id]/route.ts.
// D386 mirror D361 · D394 capability gate · D368-parity defense-in-depth.
//
// Guard chain — 18 assertion:
//   M1 · GET requires wsId + LEADER role
//   M2 · GET requires capability enrich-key-approve (D394)
//   M3 · GET forbidden-no-capability error surfaced with hint
//   M4 · GET query filters (workspaceId, status='PENDING')
//   M5 · GET builds approverHasKey map from enrichmentProviderKey.findMany scope=delegatable
//   M6 · POST refuses LEADER+ (D394 defense · role-cannot-request hint)
//   M7 · POST idempotent findFirst PENDING dedup
//   M8 · POST race handler with re-read fallback
//   M9 · POST creates row with status:'PENDING'
//   M10 · POST fires Alert via fireEnrichmentKeyRequestAlert (best-effort catch)
//   M11 · PATCH requires wsId + LEADER
//   M12 · PATCH requires capability enrich-key-approve
//   M13 · PATCH action must be 'approve' or 'reject' (invalid-action 400)
//   M14 · PATCH not-PENDING returns 409
//   M15 · PATCH approve upserts EnrichmentProviderKeyGrant via granteeId_enrichmentProviderKeyId composite
//   M16 · PATCH approve rejects with no-delegatable-key + hint tiếng Việt if key missing
//   M17 · DELETE cancel own PENDING sets status CANCELLED (requester ownership check)
//   M18 · Both routes runtime nodejs + force-dynamic

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const REQ_LIST = join(ROOT, 'src/app/api/enrichment/keys/request/route.ts');
const REQ_ID = join(ROOT, 'src/app/api/enrichment/keys/request/[id]/route.ts');

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K-TRAFFIC-V2-β · REQUEST FLOW source-truth · 18 assertion');

const listSrc = readFileSync(REQ_LIST, 'utf8');
const idSrc = readFileSync(REQ_ID, 'utf8');

// Split GET vs POST vs PATCH vs DELETE bodies for scoped grep.
function fnBody(src, name) {
  const re = new RegExp(`export async function ${name}\\s*\\([\\s\\S]*?\\n\\}`, 'm');
  const m = src.match(re);
  return m ? m[0] : '';
}
const getBody = fnBody(listSrc, 'GET');
const postBody = fnBody(listSrc, 'POST');
const patchBody = fnBody(idSrc, 'PATCH');
const deleteBody = fnBody(idSrc, 'DELETE');

assert(
  /await hasWsRole\(session,\s*['"]LEADER['"]\)/.test(getBody) && /getEffectiveRole\(session\)/.test(getBody),
  'M1 · GET requires wsId + LEADER role',
);
assert(
  /await hasPermission\(session,\s*['"]enrich-key-approve['"]\)/.test(getBody),
  'M2 · GET requires capability enrich-key-approve (D394)',
);
assert(
  /'forbidden-no-capability'|"forbidden-no-capability"/.test(getBody) && /hint:/.test(getBody),
  'M3 · GET forbidden-no-capability + hint surfaced',
);
assert(
  /workspaceId:\s*wsId[\s\S]*?status:\s*['"]PENDING['"]/.test(getBody),
  'M4 · GET query filters (workspaceId, status=PENDING)',
);
assert(
  /enrichmentProviderKey\.findMany[\s\S]*?scope:\s*['"]delegatable['"]/.test(getBody)
    && /approverHasKey/.test(getBody),
  'M5 · GET builds approverHasKey map from enrichmentProviderKey delegatable',
);
assert(
  /await hasWsRole\(session,\s*['"]LEADER['"]\)/.test(postBody) && /'role-cannot-request'|"role-cannot-request"/.test(postBody),
  'M6 · POST refuses LEADER+ (D394 defense-in-depth · role-cannot-request)',
);
assert(
  /enrichmentProviderKeyRequest\.findFirst\(\{[\s\S]*?status:\s*['"]PENDING['"]/.test(postBody)
    && /dedup:\s*true/.test(postBody),
  'M7 · POST idempotent findFirst PENDING → dedup=true',
);
assert(
  (postBody.match(/enrichmentProviderKeyRequest\.findFirst/g) || []).length >= 2,
  'M8 · POST race handler re-reads (2 findFirst occurrences)',
);
assert(
  /enrichmentProviderKeyRequest\.create[\s\S]*?status:\s*['"]PENDING['"]/.test(postBody),
  'M9 · POST creates row with status: PENDING',
);
assert(
  /fireEnrichmentKeyRequestAlert\(/.test(postBody) && /\.catch\(\(\)\s*=>\s*\{\s*\}\)/.test(postBody),
  'M10 · POST fires Alert via fireEnrichmentKeyRequestAlert (best-effort catch)',
);
assert(
  /await hasWsRole\(session,\s*['"]LEADER['"]\)/.test(patchBody) && /getEffectiveRole\(session\)/.test(patchBody),
  'M11 · PATCH requires wsId + LEADER',
);
assert(
  /await hasPermission\(session,\s*['"]enrich-key-approve['"]\)/.test(patchBody),
  'M12 · PATCH requires capability enrich-key-approve',
);
assert(
  /action !== ['"]approve['"] && action !== ['"]reject['"]/.test(patchBody) && /'invalid-action'|"invalid-action"/.test(patchBody),
  'M13 · PATCH action must be approve|reject (invalid-action 400)',
);
assert(
  /request\.status\s*!==\s*['"]PENDING['"]/.test(patchBody) && /status:\s*409/.test(patchBody) && /'not-pending'|"not-pending"/.test(patchBody),
  'M14 · PATCH not-PENDING returns 409',
);
assert(
  /enrichmentProviderKeyGrant\.upsert\([\s\S]*?granteeId_enrichmentProviderKeyId/.test(patchBody),
  'M15 · PATCH approve upserts via granteeId_enrichmentProviderKeyId composite',
);
assert(
  /'no-delegatable-key'|"no-delegatable-key"/.test(patchBody) && /Bạn chưa có key/.test(patchBody),
  'M16 · PATCH approve → no-delegatable-key + hint tiếng Việt when key missing',
);
assert(
  /status:\s*['"]CANCELLED['"]/.test(deleteBody) && /request\.requesterId\s*!==\s*session\.sub/.test(deleteBody),
  'M17 · DELETE cancel own PENDING → CANCELLED + requester ownership check',
);
assert(
  /export const runtime\s*=\s*['"]nodejs['"]/.test(listSrc)
    && /export const dynamic\s*=\s*['"]force-dynamic['"]/.test(listSrc)
    && /export const runtime\s*=\s*['"]nodejs['"]/.test(idSrc)
    && /export const dynamic\s*=\s*['"]force-dynamic['"]/.test(idSrc),
  'M18 · Both routes runtime nodejs + force-dynamic',
);

console.log(`\n  ${pass} pass / ${fail} fail`);
