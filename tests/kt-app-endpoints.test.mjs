// kt-app-endpoints (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)
//
// Source-truth guards (memory HARD: feedback_test_guard_reads_source) for the
// two β Overview endpoints α mints per Q-84-11 + Q-84-12:
//   (A) GET /api/affiliate-profiles/[id] · response includes `profile.stats`
//       with 6 fields (totalCommission · commissionReceived · commissionPending
//       · participationCount · accountsCount · refLinksActive).
//   (B) GET /api/affiliate-profiles/[id]/activity · new endpoint · returns
//       classified audit rows for a single profile · dual-accept prefixes.
//
// Reads route.ts sources · no Prisma runtime.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DETAIL_ROUTE = join(ROOT, 'src', 'app', 'api', 'affiliate-profiles', '[id]', 'route.ts');
const ACTIVITY_ROUTE = join(ROOT, 'src', 'app', 'api', 'affiliate-profiles', '[id]', 'activity', 'route.ts');

// ══════════════════════════ (A) Stats extension ══════════════════════════

test('stats · [id]/route.ts exists', () => {
  assert.equal(existsSync(DETAIL_ROUTE), true);
});

test('stats · GET response body carries profile.stats with all 6 fields', () => {
  const src = readFileSync(DETAIL_ROUTE, 'utf8');
  assert.match(src, /const stats\s*=\s*\{/, 'must construct stats object');
  for (const field of [
    'totalCommission',
    'commissionReceived',
    'commissionPending',
    'participationCount',
    'accountsCount',
    'refLinksActive',
  ]) {
    // Accept explicit `field:` OR ES shorthand `field,` `field}` `field\n` (both are valid stats keys)
    const re = new RegExp(`\\b${field}\\s*[:,}\\s]`);
    assert.match(src, re, `stats must include ${field}`);
  }
});

test('stats · commissionEntry aggregate discriminates received vs pending by soldAt', () => {
  const src = readFileSync(DETAIL_ROUTE, 'utf8');
  assert.match(
    src,
    /soldAt:\s*\{\s*not:\s*null\s*\}/,
    'received sum must filter soldAt NOT NULL',
  );
  assert.match(
    src,
    /soldAt:\s*null/,
    'pending sum must filter soldAt NULL',
  );
});

test('stats · refLinksActive uses active=true filter', () => {
  const src = readFileSync(DETAIL_ROUTE, 'utf8');
  assert.match(
    src,
    /prisma\.refLink\.count\s*\(\s*\{\s*where:\s*\{\s*participationId:.*active:\s*true/s,
    'refLinksActive must count only active RefLinks',
  );
});

test('stats · empty participations → all-zero aggregates (no query on empty IN clause)', () => {
  const src = readFileSync(DETAIL_ROUTE, 'utf8');
  assert.match(
    src,
    /partIds\.length\s*\?\s*prisma\.commissionEntry/,
    'guard against empty partIds must skip aggregate queries (Prisma IN [] pitfall)',
  );
});

// ══════════════════════════ (B) Activity endpoint ══════════════════════════

test('activity · route file exists at [id]/activity/route.ts', () => {
  assert.equal(existsSync(ACTIVITY_ROUTE), true);
});

test('activity · exports GET (Next.js App Router)', () => {
  const src = readFileSync(ACTIVITY_ROUTE, 'utf8');
  assert.match(src, /export async function GET/, 'must export GET handler');
});

test('activity · dual-accept prefixes PROFILE.* AND AFFILIATE_PROFILE.*', () => {
  const src = readFileSync(ACTIVITY_ROUTE, 'utf8');
  assert.match(src, /startsWith:\s*['"]PROFILE\.['"]/, 'kỳ 3 alias PROFILE.*');
  assert.match(src, /startsWith:\s*['"]AFFILIATE_PROFILE\.['"]/, 'kỳ 1/2 legacy AFFILIATE_PROFILE.*');
});

test('activity · dual-accept ACCOUNT.* AND AFFILIATE_NETWORK_ACCOUNT.* + PARTICIPATION.*', () => {
  const src = readFileSync(ACTIVITY_ROUTE, 'utf8');
  assert.match(src, /startsWith:\s*['"]ACCOUNT\.['"]/);
  assert.match(src, /startsWith:\s*['"]AFFILIATE_NETWORK_ACCOUNT\.['"]/);
  assert.match(src, /startsWith:\s*['"]PARTICIPATION\.['"]/);
});

test('activity · scope filter includes target/targetId + meta.profileId + meta.profileCode', () => {
  const src = readFileSync(ACTIVITY_ROUTE, 'utf8');
  assert.match(src, /target:\s*\{\s*in:\s*\[['"]affiliate-profile['"]/, 'target filter present');
  assert.match(src, /profileId":\$\{profileId\}|"profileId":\$\{profileId\}/);
  assert.match(src, /"profileCode":"\$\{profile\.profileCode\}"/, 'profileCode meta scope');
});

test('activity · classifies rows via classifyAuditRow from offer-history.mjs', () => {
  const src = readFileSync(ACTIVITY_ROUTE, 'utf8');
  assert.match(
    src,
    /import\s*\{\s*classifyAuditRow\s*\}\s*from\s*['"]@\/lib\/audit\/offer-history\.mjs['"]/,
    'must import classifier (RULE-3 · no second copy)',
  );
});

test('activity · NEVER queries SystemAuditLog (D045 · D078)', () => {
  const src = readFileSync(ACTIVITY_ROUTE, 'utf8');
  assert.doesNotMatch(
    src,
    /prisma\.systemAuditLog/,
    'route must NEVER query SystemAuditLog table',
  );
});

test('activity · default limit 4 · caps at MAX_LIMIT 100', () => {
  const src = readFileSync(ACTIVITY_ROUTE, 'utf8');
  assert.match(src, /DEFAULT_LIMIT\s*=\s*4/);
  assert.match(src, /MAX_LIMIT\s*=\s*100/);
});

test('activity · resolves actor names via prisma.user.findMany', () => {
  const src = readFileSync(ACTIVITY_ROUTE, 'utf8');
  assert.match(src, /prisma\.user\.findMany/, 'must resolve actor identities');
});
