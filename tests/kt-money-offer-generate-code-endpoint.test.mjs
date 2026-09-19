// K-MONEY-GRAIN β · 2026-09-20 · HF-Bug3 endpoint source-truth guards
//
// Reads `src/app/api/affiliate-offers/[id]/generate-code/route.ts` and asserts
// the shape of the POST handler: role gate LEADER · workspace scope guard ·
// double-generation guard 400 · landing-domain-empty guard 400 · bad-id
// guard 400 · $transaction wraps registry lookup + optional insert + offer
// update · resolveOfferCode imported (D437 widen ladder reused) · audit
// OFFER.CODE_GENERATED emitted with D442 dual-accept structured meta shape
// (before/after) · response body carries {ok, code, widened, length}.
//
// Source-truth pattern per memory HARD `feedback_test_guard_reads_source`
// and D314 adversarial sweep · no Prisma runtime · no mocking layer.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveOfferCode,
  buildOfferPrefixCandidates,
} from '../src/lib/affiliate-profile/offer-code.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const ROUTE = join(
  ROOT,
  'src', 'app', 'api', 'affiliate-offers', '[id]', 'generate-code', 'route.ts',
);

// ═══════════════════════ (A) File + shape ═══════════════════════

test('route file exists at src/app/api/affiliate-offers/[id]/generate-code/route.ts', () => {
  assert.equal(existsSync(ROUTE), true);
});

test('exports POST handler (Next.js App Router)', () => {
  const src = readFileSync(ROUTE, 'utf8');
  assert.match(src, /export async function POST/, 'must export POST handler');
});

test('runtime=nodejs + dynamic=force-dynamic (server-side gate discipline)', () => {
  const src = readFileSync(ROUTE, 'utf8');
  assert.match(src, /export const runtime\s*=\s*['"]nodejs['"]/);
  assert.match(src, /export const dynamic\s*=\s*['"]force-dynamic['"]/);
});

// ═══════════════════════ (B) Role gate LEADER ═══════════════════════

test('role gate: checkApiRole(\'LEADER\') · returns Response on fail (401 or 403)', () => {
  const src = readFileSync(ROUTE, 'utf8');
  assert.match(src, /import\s*\{[^}]*checkApiRole[^}]*\}\s*from\s*['"]@\/lib\/auth['"]/);
  assert.match(src, /checkApiRole\(\s*['"]LEADER['"]\s*\)/);
  assert.match(src, /guard\s+instanceof\s+Response/);
});

// ═══════════════════════ (C) Workspace scope ═══════════════════════

test('workspace scope: scopeWorkspaceId + wsClause guards findFirst', () => {
  const src = readFileSync(ROUTE, 'utf8');
  assert.match(src, /import\s*\{\s*scopeWorkspaceId\s*\}\s*from\s*['"]@\/lib\/ws-scope['"]/);
  assert.match(src, /scopeWorkspaceId\(\s*session\s*\)/);
  assert.match(src, /prisma\.affiliateOffer\.findFirst/);
});

// ═══════════════════════ (D) Guards return correct error codes ═══════════════════════

test('bad-id guard: Number.isFinite check → 400 bad-id', () => {
  const src = readFileSync(ROUTE, 'utf8');
  assert.match(src, /Number\.isFinite\(\s*offerId\s*\)/);
  assert.match(src, /['"]bad-id['"]/);
});

test('not-found guard: findFirst=null → 404 not-found', () => {
  const src = readFileSync(ROUTE, 'utf8');
  assert.match(src, /['"]not-found['"]/);
  assert.match(src, /status:\s*404/);
});

test('double-generation guard: existing.projectCode != null → 400 already-generated + current', () => {
  const src = readFileSync(ROUTE, 'utf8');
  assert.match(src, /existing\.projectCode\s*!=\s*null/);
  assert.match(src, /['"]already-generated['"]/);
  assert.match(src, /current:\s*existing\.projectCode/);
});

test('landing-domain-empty guard: empty/whitespace landingDomain → 400', () => {
  const src = readFileSync(ROUTE, 'utf8');
  assert.match(src, /existing\.landingDomain[^\n]+trim\(\)/);
  assert.match(src, /['"]landing-domain-empty['"]/);
});

// ═══════════════════════ (E) Transaction integrity ═══════════════════════

test('transaction: registry findMany + optional create + offer update wrapped in prisma.$transaction', () => {
  const src = readFileSync(ROUTE, 'utf8');
  assert.match(src, /prisma\.\$transaction\(\s*async\s*\(\s*tx\s*\)/);
  assert.match(src, /tx\.offerDomainPrefix\.findMany/);
  assert.match(src, /tx\.offerDomainPrefix\.create/);
  assert.match(src, /tx\.affiliateOffer\.update/);
});

test('resolveOfferCode reused from sidecar (D437 ladder · single home)', () => {
  const src = readFileSync(ROUTE, 'utf8');
  assert.match(
    src,
    /import\s*\{[^}]*resolveOfferCode[^}]*\}\s*from\s*['"]@\/lib\/affiliate-profile\/offer-code\.mjs['"]/,
    'endpoint must import resolveOfferCode (never re-implement)',
  );
});

// ═══════════════════════ (F) Audit emission ═══════════════════════

test('audit: OFFER.CODE_GENERATED action with D442 structured meta (before/after)', () => {
  const src = readFileSync(ROUTE, 'utf8');
  assert.match(src, /import\s*\{[^}]*audit[^}]*\}\s*from\s*['"]@\/lib\/audit['"]/);
  assert.match(src, /action:\s*['"]OFFER\.CODE_GENERATED['"]/);
  assert.match(src, /target:\s*['"]offer['"]/);
  assert.match(src, /targetId:\s*offerId/);
  assert.match(src, /before:\s*\{\s*projectCode:\s*null\s*\}/);
  assert.match(src, /after:\s*\{/);
});

// ═══════════════════════ (G) Response shape ═══════════════════════

test('success response body: {ok:true, code, widened, length}', () => {
  const src = readFileSync(ROUTE, 'utf8');
  assert.match(src, /ok:\s*true/);
  assert.match(src, /code:\s*generated\.code/);
  assert.match(src, /widened:\s*generated\.widened/);
  assert.match(src, /length:\s*generated\.length/);
});

// ═══════════════════════ (H) D437 widen ladder behaviour (source-truth: sidecar) ═══════════════════════

test('D437 widen ladder · fresh registry · everbee.io → EVER · widened=false · length=4', () => {
  const { code, isNew } = resolveOfferCode({ rootDomain: 'everbee.io', existing: [] });
  assert.equal(code, 'EVER');
  assert.equal(isNew, true);
  assert.equal(code.length, 4);
});

test('D437 widen ladder · EVER claimed by other domain · everbee.io widens to EVERB · widened=true · length=5', () => {
  const existing = [{ rootDomain: 'evernote.com', code: 'EVER' }];
  const { code, isNew } = resolveOfferCode({ rootDomain: 'everbee.io', existing });
  assert.equal(code, 'EVERB');
  assert.equal(isNew, true);
  assert.equal(code.length, 5);
});

test('D437 widen ladder · EVER+EVERB both claimed · everbee.io widens to EVERBE · length=6', () => {
  const existing = [
    { rootDomain: 'evernote.com', code: 'EVER' },
    { rootDomain: 'evrbrand.com', code: 'EVERB' },
  ];
  const { code } = resolveOfferCode({ rootDomain: 'everbee.io', existing });
  assert.equal(code, 'EVERBE');
  assert.equal(code.length, 6);
});

test('D437 widen ladder · rootDomain already registered · reuses existing code · isNew=false', () => {
  const existing = [{ rootDomain: 'everbee.io', code: 'EVER' }];
  const { code, isNew } = resolveOfferCode({ rootDomain: 'everbee.io', existing });
  assert.equal(code, 'EVER');
  assert.equal(isNew, false);
});

test('D437 widen chain · buildOfferPrefixCandidates covers 4→8 length (upper bound Math.min(8, upper.length))', () => {
  const chain = buildOfferPrefixCandidates('everbee.io');
  // "everbee" is 7 chars → chain is length 4 to 7 = 4 candidates
  assert.deepEqual(chain, ['EVER', 'EVERB', 'EVERBE', 'EVERBEE']);
});

// ═══════════════════════ (I) Error path guards ═══════════════════════

test('offer-code-gen-failed 500 · transaction throw surfaced with message', () => {
  const src = readFileSync(ROUTE, 'utf8');
  assert.match(src, /['"]offer-code-gen-failed['"]/);
  assert.match(src, /status:\s*500/);
});
