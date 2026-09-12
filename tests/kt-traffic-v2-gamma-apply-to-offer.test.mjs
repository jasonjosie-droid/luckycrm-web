// K-TRAFFIC-V2-γ · /api/enrichment/apply-to-offer source-truth guard.
// Verify body shape enforcement · applyToNullOnly literal-true guard · NULL-only write · ws isolation · audit call.
// Assertion target ≥ 15 (§5 test table row 6).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src', 'app', 'api', 'enrichment', 'apply-to-offer', 'route.ts'), 'utf8');

test('APP-01 · POST handler exported', () => {
  assert.match(SRC, /export async function POST\(req:\s*Request\)/);
});

test('APP-02 · runtime nodejs + force-dynamic (K-TRAFFIC-V2 RULES §5.2)', () => {
  assert.match(SRC, /export const runtime\s*=\s*['"]nodejs['"]/);
  assert.match(SRC, /export const dynamic\s*=\s*['"]force-dynamic['"]/);
});

test('APP-03 · Auth gate via checkApiRole("STAFF") (sibling pattern /api/offers/[id]/enrich-apply)', () => {
  assert.match(SRC, /checkApiRole\(['"]STAFF['"]\)/);
});

test('APP-04 · applyToNullOnly !== true → 400 error:"apply-to-null-only-hardcoded" (D387 lock)', () => {
  assert.match(SRC, /body\.applyToNullOnly\s*!==\s*true/);
  assert.match(SRC, /error:\s*['"]apply-to-null-only-hardcoded['"]/);
  assert.match(SRC, /status:\s*400/);
});

test('APP-05 · Missing/invalid body → 400 error:"invalid-body"', () => {
  assert.match(SRC, /error:\s*['"]invalid-body['"]/);
});

test('APP-06 · Offer not found → 404 error:"offer-not-found"', () => {
  assert.match(SRC, /error:\s*['"]offer-not-found['"]/);
  assert.match(SRC, /status:\s*404/);
});

test('APP-07 · Workspace isolation via scopeWorkspaceId + wsClause AND clause', () => {
  assert.match(SRC, /scopeWorkspaceId\(session\)/);
  assert.match(SRC, /workspaceId:\s*ws\s*===\s*-1\s*\?\s*-1\s*:\s*ws/);
  assert.match(SRC, /AND:\s*\[\{\s*id:\s*offerId\s*\},\s*wsClause\]/);
});

test('APP-08 · MANUAL-WINS: only write when current field is null', () => {
  assert.match(SRC, /if\s*\(current\s*==\s*null\)/);
});

test('APP-09 · Audit call OFFER.ENRICHMENT_APPLY_TO_NULL fires only on write', () => {
  assert.match(SRC, /action:\s*['"]OFFER\.ENRICHMENT_APPLY_TO_NULL['"]/);
  assert.match(SRC, /source:\s*['"]DomainEnrichmentPanel['"]/);
});

test('APP-10 · Response 200 shape: { ok, applied[], skipped[] }', () => {
  assert.match(SRC, /return NextResponse\.json\(\{\s*ok:\s*true,\s*applied,\s*skipped\s*\}/);
});

test('APP-11 · Response 200 with empty applied still returns skipped list', () => {
  assert.match(SRC, /if\s*\(applied\.length\s*===\s*0\)/);
  assert.match(SRC, /applied:\s*\[\],\s*skipped/);
});

test('APP-12 · Field mapping includes all 6 target columns', () => {
  for (const col of ['trafficMonthly', 'affiliateNetwork', 'payoutTerms', 'minPay', 'commissionPct', 'payoutModel']) {
    assert.match(SRC, new RegExp(`column:\\s*['"]${col}['"]`), `missing mapper for ${col}`);
  }
});

test('APP-13 · commissionPct extracted as decimal fraction (÷100)', () => {
  assert.match(SRC, /num\s*\/\s*100/);
});

test('APP-14 · payoutModel translates commissionType → uppercase enum', () => {
  assert.match(SRC, /return\s*['"]RECURRING['"]/);
  assert.match(SRC, /return\s*['"]LIFETIME['"]/);
  assert.match(SRC, /return\s*['"]CPA['"]/);
});

test('APP-15 · Conflict 409 surfaced when Prisma reports "Record to update not found" (optimistic)', () => {
  assert.match(SRC, /Record to update not found\|version\|conflict/);
  assert.match(SRC, /status:\s*409/);
  assert.match(SRC, /error:\s*['"]conflict['"]/);
});

test('APP-16 · Type-imports NormalizedResult from α provider (typeOnly, no runtime coupling)', () => {
  assert.match(SRC, /import type\s*\{\s*NormalizedResult\s*\}\s*from\s*['"]@\/lib\/enrich\/provider['"]/);
});

test('APP-17 · No hardcoded slug reference (④ DI DỜI · D148)', () => {
  assert.doesNotMatch(SRC, /\/traffic-analysis/);
  assert.doesNotMatch(SRC, /\/affiliate-offers/);
});

test('APP-18 · Header comment cites D387 lock + K-TRAFFIC-V2-γ + Jason phán', () => {
  assert.match(SRC, /K-TRAFFIC-V2-γ/);
  assert.match(SRC, /D387/);
  assert.match(SRC, /Jason phán/);
});
