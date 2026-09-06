// K-ADS-SCANNER-HF-β · CP-2 · D368 preflight role gate.
//
// Before HF-β, ExtractAllModal.tsx L280 rendered GrantRequestButton for every
// preflight-unavailable state — FOUNDER hit STAFF-only D361 request flow →
// self-approve dead-end. D368 gates by server-computed `canOwn`: LEADER/FOUNDER
// get an install-personal-key prompt; STAFF keeps the D361 grant-request flow.
// Server /api/ai/keys/request POST refuses LEADER+ callers with a 403 hint.
//
// Grep-based per Ⓜ3 · Node-mjs source-truth (no RTL).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const MODAL = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'ExtractAllModal.tsx');
const PROBE = join(ROOT, 'src', 'app', 'api', 'ai', 'keys', 'probe', 'route.ts');
const REQUEST = join(ROOT, 'src', 'app', 'api', 'ai', 'keys', 'request', 'route.ts');

const modal = readFileSync(MODAL, 'utf8');
const probe = readFileSync(PROBE, 'utf8');
const request = readFileSync(REQUEST, 'utf8');

test('D368 · probe response carries canOwn on every branch (server-authoritative role source)', () => {
  // Every code path returning NextResponse.json({... available ...}) must include canOwn.
  const jsonReturns = probe.match(/NextResponse\.json\(\{[\s\S]*?\}\)/g) || [];
  assert.ok(jsonReturns.length >= 4, 'probe should have ≥4 json returns (personal · delegated · env · unavailable)');
  for (const ret of jsonReturns) {
    if (/invalid-provider/.test(ret)) continue; // 400 pre-role-resolution guard has no canOwn
    assert.match(ret, /canOwn\b/, `probe json return missing canOwn: ${ret.slice(0, 80)}…`);
  }
  assert.match(probe, /const canOwn = canOwnAiKey\(effectiveRoleForOwn\)/, 'canOwn derived from canOwnAiKey guard, not a client-trusted role literal');
});

test('D368 · ExtractAllModal preflight branches on probe.canOwn (no client-side role assertion)', () => {
  // ProbeState 'unavailable' variant must carry canOwn.
  assert.match(
    modal,
    /status:\s*'unavailable';[\s\S]{0,120}canOwn:\s*boolean/,
    'ProbeState unavailable variant declares canOwn: boolean',
  );
  // The preflight render must gate on probe.canOwn.
  assert.match(
    modal,
    /probe\.canOwn\s*\?/,
    'preflight render splits on probe.canOwn',
  );
  // No client-side role literal comparison — we never trust a client-asserted role.
  assert.doesNotMatch(
    modal,
    /(userRole|session\.role)\s*===\s*['"](STAFF|LEADER|FOUNDER|SYSTEM)['"]/,
    'no client-side role literal check (server canOwn is the source of truth)',
  );
});

test('D368 · LEADER/FOUNDER branch renders install-prompt CTA and NOT the GrantRequestButton', () => {
  // Isolate the canOwn=true branch (the ternary's truthy arm through its closing tag).
  const ternary = modal.match(/probe\.canOwn\s*\?\s*\(([\s\S]*?)\)\s*:\s*\(/);
  assert.ok(ternary, 'canOwn ternary present');
  const leaderBranch = ternary[1];
  assert.match(leaderBranch, /\/settings\/ai-keys/, 'LEADER+ branch links to /settings/ai-keys');
  assert.match(leaderBranch, /Cài Personal Key/, 'LEADER+ branch shows install-prompt CTA');
  assert.doesNotMatch(leaderBranch, /<GrantRequestButton/, 'LEADER+ branch must NOT render GrantRequestButton');
});

test('D368 · STAFF branch keeps GrantRequestButton + install link (D361 flow preserved)', () => {
  // The falsy arm continues to end of the outer div — grab a big enough window.
  const falsyArm = modal.match(/probe\.canOwn\s*\?\s*\([\s\S]*?\)\s*:\s*\(([\s\S]*?)\}\s*<\/div>\s*\)\}/);
  assert.ok(falsyArm, 'canOwn ternary falsy arm parseable');
  const staffBranch = falsyArm[1];
  assert.match(staffBranch, /<GrantRequestButton\b/, 'STAFF branch renders GrantRequestButton (D361 unchanged)');
  assert.match(staffBranch, /\/settings\/ai-keys/, 'STAFF branch keeps install link as secondary option');
});

test('D368 · POST /api/ai/keys/request refuses LEADER+ with 403 role-cannot-request', () => {
  assert.match(
    request,
    /hasWsRole\(session,\s*'LEADER'\)[\s\S]{0,300}status:\s*403/,
    'POST checks hasWsRole(session, LEADER) then returns 403',
  );
  assert.match(request, /role-cannot-request/, '403 uses role-cannot-request error code (matches D368 client hint)');
});
