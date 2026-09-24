// Block 4-CRM · LPP de-stealth + v1 SYSTEM-key removal (D459 · D464 · D465)
// kỳ MASTERMIND-WHITEWASH-HANDOFF · worker luckycrm-and-luckyplayer-e9
//
// What this proves (acceptance §3):
//   (a) an authed-but-unauthorized caller on stream/ack gets 403, NOT an
//       existence-hiding 404 (Pattern B · D465) — while genuine resource-absent
//       404s STAY 404 (unknown deviceId · missing command row).
//   (b) a v1 API key reads/writes ONLY its own workspace — no isSystem
//       cross-tenant escape anywhere (D464).
//   (c) the three write endpoints still reject an untokened write with 401
//       (Pattern A · already landed 2a — must remain intact).
//   (d) 2fa-code Option-C is UNTOUCHED: dual auth + server-side TOTP (secret
//       never in a response) + its cross-workspace 404 stays 404 (ARCH §2.4
//       exemption · NOT a Pattern-B flip).
//   + the residual system-root cross-tenant bypass is gone from stream/ack.
//
// Test shape (house idiom · workspace-resolution-parity.test.mjs):
//   §0 SOURCE-TRUTH GUARD — reads the real route/*.ts source, asserts the
//      invariants. This is the ONLY layer that counts as evidence: reverting a
//      file to its pre-block shape turns this block RED. (feedback_test_guard_reads_source)
//   §1 BEHAVIORAL MIRROR — mirrors the auth decision as a cross-product. Living
//      documentation + future guard; NOT evidence (source can drift while the
//      mirror stays green · pipeline-wiring-guard).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');
const read = (rel) => readFileSync(join(SRC, rel), 'utf8');

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const assert = (cond, msg) => (cond ? ok(msg) : bad(msg));

console.log('Block 4-CRM · LPP de-stealth + v1 SYSTEM-key removal');

// ════════════════════════════════════════════════════════════════════════
// §0 · SOURCE-TRUTH GUARD
// ════════════════════════════════════════════════════════════════════════
console.log('\n§0 SOURCE-TRUTH GUARD');

// ── stream: Pattern-B flip + system-root bypass removed ──────────────────
{
  const s = read('app/api/lpp/stream/route.ts');
  assert(s.includes("error: 'device-not-owned' }), { status: 403 }"),
    'stream: authed-non-owner device → 403 (Pattern B flip)');
  assert(!s.includes("error: 'device-not-owned' }), { status: 404 }"),
    'stream: no leftover 404 on the ownership branch');
  assert(s.includes("error: 'device-unknown' }), { status: 404 }"),
    'stream: genuinely unknown deviceId STAYS 404 (not a flip)');
  assert(s.includes('if (!isOwner && !sameWs)'),
    'stream: ownership guard is (isOwner || sameWs) only — no SYSTEM branch');
  assert(!s.includes('system-root') && !s.includes('isSystemToken'),
    'stream: system-root cross-tenant bypass removed (B · D464)');
  assert(s.includes('!lpp.authenticated') && s.includes('status: 401'),
    'stream: untokened/invalid LPP request → 401 (unchanged)');
}

// ── ack: Pattern-B flip anchored to the ownership guard, absence stays 404 ─
{
  const s = read('app/api/lpp/ack/route.ts');
  // Anchor discipline: BOTH :24 and :35 emit the literal 'command-not-found';
  // the ownership branch flips to 403, the genuine (!cmd) absence stays 404.
  assert(s.includes("error: 'command-not-found' }, { status: 403 }"),
    'ack: authed-non-owner command → 403 (Pattern B flip, ownership branch)');
  assert(s.includes("if (!cmd) return NextResponse.json({ ok: false, error: 'command-not-found' }, { status: 404 })"),
    'ack: missing command row (!cmd) STAYS 404 (genuine absence, left alone)');
  assert(s.includes("error: 'device-mismatch' }, { status: 403 }"),
    'ack: device-mismatch stays 403 (shape precedent · unchanged)');
  assert(s.includes('if (!isOwner && !sameWs)'),
    'ack: ownership guard is (isOwner || sameWs) only — no SYSTEM branch');
  assert(!s.includes('system-root') && !s.includes('isSystemToken'),
    'ack: system-root cross-tenant bypass removed (B · D464)');
  assert(s.includes('!lpp.authenticated') && s.includes('status: 401'),
    'ack: untokened/invalid LPP request → 401 (unchanged)');
}

// ── api-auth.ts: the v1 SYSTEM-key surface is gone ───────────────────────
{
  const s = read('lib/api-auth.ts');
  assert(!/\bisSystem\b/.test(s),
    'api-auth: no isSystem anywhere (field + derivation + comments · C)');
  assert(s.includes('return { keyId: key.id, scopes: key.scopes, workspaceId: keyMeta.workspaceId };'),
    'api-auth: ApiAuthContext returns only {keyId, scopes, workspaceId}');
  assert(!s.includes('creator') && !s.includes("select: { workspaceId: true, createdBy: true }"),
    'api-auth: creator-derived isSystem lookup removed (one fewer DB round-trip)');
}

// ── v1 routes: every read/write is workspace-scoped by construction ──────
{
  const acc = read('app/api/v1/accounts/route.ts');
  assert(!acc.includes('auth.isSystem'), 'v1/accounts: no auth.isSystem bypass');
  assert(acc.includes('const wsFilter = { workspaceId: auth.workspaceId }'),
    'v1/accounts: filter is always { workspaceId }');

  const cid = read('app/api/v1/accounts/[cid]/route.ts');
  assert(!cid.includes('auth.isSystem'), 'v1/accounts/[cid]: no auth.isSystem bypass');
  assert(cid.includes('if (account.workspaceId !== auth.workspaceId)') && cid.includes("status: 404"),
    'v1/accounts/[cid]: cross-tenant CID → 404 (kept · D465 cross-tenant isolation)');

  const camp = read('app/api/v1/campaigns/route.ts');
  assert(!camp.includes('auth.isSystem'), 'v1/campaigns: no auth.isSystem bypass');
  assert(camp.includes('{ workspaceId: auth.workspaceId }'),
    'v1/campaigns: account filter is always workspace-scoped');

  const al = read('app/api/v1/alerts/route.ts');
  assert(!al.includes('auth.isSystem'), 'v1/alerts: no auth.isSystem bypass (GET + POST)');
  assert(al.includes('relatedCid: { in: cids.map'),
    'v1/alerts GET: alerts always scoped to the workspace CID list');
  assert(al.includes('if (relatedCid) {'),
    'v1/alerts POST: relatedCid workspace-ownership check always runs');
}

// ── Pattern-A 401s intact on the three write endpoints (do NOT re-touch) ──
for (const rel of ['app/api/lpp/sync/route.ts', 'app/api/lpp/sync/deep-sync/route.ts', 'app/api/lpp/statement-history/route.ts']) {
  const s = read(rel);
  assert(s.includes('!lpp.authenticated') && s.includes('status: 401'),
    `Pattern A: ${rel.split('/lpp/')[1]} rejects untokened write → 401 (intact)`);
}

// ── 2fa-code: Option-C KEPT verbatim (dual auth · server TOTP · cross-ws 404) ─
{
  const s = read('app/api/lpp/2fa-code/route.ts');
  assert(s.includes('resolveLppToken') && s.includes('getSession'),
    '2fa-code: dual auth (LppToken OR session) kept');
  assert(s.includes('totpAt('),
    '2fa-code: TOTP computed server-side (totpAt) kept');
  assert(s.includes("error: 'not-found' }, { status: 404 }"),
    '2fa-code: cross-workspace lookup STAYS 404 (ARCH §2.4 Option-C exemption · NOT a Pattern-B flip)');
  // secret never leaves the server: every totpSecret occurrence is a DB select
  // or the server-side totpAt() call — never placed into a response body.
  const secretLines = s.split('\n').filter((l) => l.includes('totpSecret'));
  const secretAllowed = /select:|totpAt\(|type Row|!row\.totpSecret/; // DB select, server compute, type decl, presence-guard
  assert(secretLines.length > 0 && secretLines.every((l) => secretAllowed.test(l)),
    '2fa-code: totpSecret only in DB select / totpAt() / presence-guard — never in a response body');
  assert(!/(NextResponse\.json|new Response)\([^\n]*totpSecret/.test(s),
    '2fa-code: no response construction inlines totpSecret (secret never leaves the server)');
}

// ════════════════════════════════════════════════════════════════════════
// §1 · BEHAVIORAL MIRROR (documentation · NOT evidence)
// ════════════════════════════════════════════════════════════════════════
console.log('\n§1 BEHAVIORAL MIRROR');

// LPP device ownership after de-stealth: no SYSTEM bypass — an LPP token acts
// only within its own workspace. Return code is 403 when authed-but-not-owner,
// 404 only when the resource genuinely does not exist.
function lppOwnership({ authenticated, deviceExists, isOwner, sameWs }) {
  if (!authenticated) return 401;
  if (!deviceExists) return 404;          // genuine absence (unknown deviceId / missing command)
  if (!isOwner && !sameWs) return 403;    // authed but not authorized (Pattern B)
  return 200;
}
assert(lppOwnership({ authenticated: false }) === 401, 'mirror: untokened → 401');
assert(lppOwnership({ authenticated: true, deviceExists: false }) === 404, 'mirror: unknown resource → 404');
assert(lppOwnership({ authenticated: true, deviceExists: true, isOwner: false, sameWs: false }) === 403,
  'mirror: authed non-owner → 403 (no SYSTEM bypass)');
assert(lppOwnership({ authenticated: true, deviceExists: true, isOwner: true, sameWs: false }) === 200,
  'mirror: owner → 200');
assert(lppOwnership({ authenticated: true, deviceExists: true, isOwner: false, sameWs: true }) === 200,
  'mirror: same-workspace → 200');

// v1 API key scope after removing isSystem: a key can only ever see its own ws.
function v1CanRead({ keyWorkspaceId, rowWorkspaceId }) {
  return keyWorkspaceId === rowWorkspaceId; // no isSystem short-circuit
}
assert(v1CanRead({ keyWorkspaceId: 5, rowWorkspaceId: 5 }) === true, 'mirror: v1 key reads own workspace');
assert(v1CanRead({ keyWorkspaceId: 5, rowWorkspaceId: 9 }) === false, 'mirror: v1 key CANNOT read another tenant');

// ════════════════════════════════════════════════════════════════════════
console.log(`\n  ${pass} pass / ${fail} fail`);
if (fail > 0) process.exit(1);
