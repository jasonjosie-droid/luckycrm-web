// kt-app-writer-guard (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)
//
// Source-truth guard (memory HARD: feedback_test_guard_reads_source) for the
// POST /api/affiliate-accounts writer-guard extensions:
//   (1) REJECT literal `networkKey='self-hosted'` (400 · error 'networkKey-reserved')
//   (2) Auto-derive networkKey when selfHostedOfferId provided (via
//       deriveNetworkKeyFromProjectCode).
//   (3) Validate selfHostedOffer visibility (workspace scope) before derive.
//
// Reads the actual route.ts source · no runtime mock. If the guard code is
// deleted or bypassed, this test catches it.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const ROUTE_FILE = join(ROOT, 'src', 'app', 'api', 'affiliate-accounts', 'route.ts');

const src = readFileSync(ROUTE_FILE, 'utf8');

// ══════════════════════════ (1) REJECT literal 'self-hosted' networkKey ══════════════════════════

test('writer guard · POST route imports deriveNetworkKeyFromProjectCode from network-provider-map', () => {
  assert.match(
    src,
    /import\s*\{\s*deriveNetworkKeyFromProjectCode\s*\}\s*from\s*['"]@\/lib\/affiliate-account\/network-provider-map\.mjs['"]/,
    'route.ts must import deriveNetworkKeyFromProjectCode from the resolver map (D441 · Q-84 Finding A)',
  );
});

test('writer guard · REJECTs rawNetworkKey === "self-hosted" with 400 networkKey-reserved', () => {
  // Two assertions coupled: comparator + error emission
  assert.match(
    src,
    /rawNetworkKey\s*===\s*['"]self-hosted['"]/,
    'route.ts must compare rawNetworkKey against literal "self-hosted" placeholder (D441 GUARD)',
  );
  assert.match(
    src,
    /error:\s*['"]networkKey-reserved['"]/,
    'route.ts must return error code "networkKey-reserved" for the rejected write',
  );
  assert.match(
    src,
    /status:\s*400/,
    'route.ts must return HTTP 400 for the rejected write',
  );
});

// ══════════════════════════ (2) Auto-derive networkKey for self-hosted ══════════════════════════

test('writer guard · auto-derives networkKey when selfHostedOfferId provided + no networkKey', () => {
  assert.match(
    src,
    /deriveNetworkKeyFromProjectCode\s*\(\s*shOffer\.projectCode\s*\)/,
    'route.ts must call deriveNetworkKeyFromProjectCode on the self-hosted offer projectCode',
  );
});

test('writer guard · validates selfHostedOffer visibility in workspace before derive', () => {
  // Fetch call to prisma.affiliateOffer.findFirst with workspaceId scope
  assert.match(
    src,
    /prisma\.affiliateOffer\.findFirst\s*\(\s*\{\s*where:\s*\{\s*id:\s*n\s*,\s*workspaceId:/,
    'route.ts must scope selfHostedOffer lookup by workspaceId (visibility ladder discipline)',
  );
});

test('writer guard · returns 404 when selfHostedOffer not found in scope', () => {
  assert.match(
    src,
    /error:\s*['"]selfHostedOffer-not-found['"]/,
    'route.ts must return "selfHostedOffer-not-found" error code',
  );
});

// ══════════════════════════ (3) End-to-end shape ══════════════════════════

test('writer guard · error message names the placeholder + guides caller', () => {
  // Must instruct the caller how to fix the request
  assert.match(
    src,
    /message:.*['"]networkKey.*must.*real provider.*selfHostedOfferId/is,
    'route.ts error message must guide caller: real provider name OR selfHostedOfferId path',
  );
});

test('writer guard · does NOT set networkKey = "self-hosted" in write data', () => {
  // No line assigns a literal "self-hosted" to the data.networkKey slot
  assert.doesNotMatch(
    src,
    /networkKey:\s*['"]self-hosted['"]/,
    'route.ts must never persist literal "self-hosted" as networkKey (writer contract)',
  );
});
