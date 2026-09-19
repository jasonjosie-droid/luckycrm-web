// kt-money-audit-meta-structured-writer (K-MONEY-GRAIN · kỳ 4 · α · 2026-09-20)
//
// Two tiers:
//   TIER A · pure logic tests for computeDelta (src/lib/audit/delta.mjs)
//     - identical objects → empty delta
//     - one changed field → one entry
//     - Decimal-like value coerces to string · equal Decimals collapse
//     - Date-like value coerces to ISO · equal Dates collapse
//     - BigInt coerces to string
//     - undefined→undefined skipped · null vs undefined not equal
//     - fields[] restricts scope + preserves order
//
//   TIER B · source-truth guards (no execution required for TS-importing writer)
//     - src/lib/audit/structured-meta.mjs exports `emitStructuredAudit` + `computeDelta`
//     - .d.mts sidecar declares matching types
//     - src/lib/audit.ts unchanged shape (audit() still exported · backward-compat)
//     - 12 emit sites migrated FROM `audit(session, {...})` TO
//       `emitStructuredAudit(session, {...})` for the required action prefixes.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeDelta, normalizeValue } from '../src/lib/audit/delta.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

// ═════════════════════════ TIER A · computeDelta pure logic ═════════════════════════

test('computeDelta · identical shallow objects → []', () => {
  const r = computeDelta({ a: 1, b: 'x' }, { a: 1, b: 'x' });
  assert.deepEqual(r, []);
});

test('computeDelta · one changed field · single entry', () => {
  const r = computeDelta({ a: 1, b: 'x' }, { a: 1, b: 'y' });
  assert.deepEqual(r, [{ field: 'b', before: 'x', after: 'y' }]);
});

test('computeDelta · added / removed fields both surface', () => {
  const r = computeDelta({ a: 1 }, { b: 2 });
  const keys = r.map((d) => d.field).sort();
  assert.deepEqual(keys, ['a', 'b']);
});

test('computeDelta · Prisma Decimal-shaped duck-type coerces to string', () => {
  const mkDecimal = (s) => ({ toFixed: () => s, toString: () => s });
  const r = computeDelta({ amount: mkDecimal('12.5') }, { amount: mkDecimal('13.0') });
  assert.equal(r.length, 1);
  assert.equal(r[0].field, 'amount');
  assert.equal(r[0].before, '12.5');
  assert.equal(r[0].after, '13.0');
});

test('computeDelta · equal Decimal duck-types collapse', () => {
  const mkDecimal = (s) => ({ toFixed: () => s, toString: () => s });
  const r = computeDelta({ amount: mkDecimal('12.5') }, { amount: mkDecimal('12.5') });
  assert.deepEqual(r, []);
});

test('computeDelta · Date coerces to ISO · equal Dates collapse', () => {
  const d1 = new Date('2026-09-20T00:00:00.000Z');
  const d2 = new Date('2026-09-21T00:00:00.000Z');
  const r = computeDelta({ at: d1 }, { at: d2 });
  assert.equal(r.length, 1);
  assert.equal(r[0].before, '2026-09-20T00:00:00.000Z');
  assert.equal(r[0].after, '2026-09-21T00:00:00.000Z');
  const eq = computeDelta({ at: d1 }, { at: new Date('2026-09-20T00:00:00.000Z') });
  assert.deepEqual(eq, []);
});

test('computeDelta · BigInt coerces to string', () => {
  const r = computeDelta({ n: 1n }, { n: 2n });
  assert.deepEqual(r, [{ field: 'n', before: '1', after: '2' }]);
});

test('computeDelta · both undefined skipped', () => {
  const r = computeDelta({ a: undefined }, { a: undefined });
  assert.deepEqual(r, []);
});

test('computeDelta · null vs undefined not equal', () => {
  const r = computeDelta({ a: null }, { a: undefined });
  assert.equal(r.length, 1);
  assert.equal(r[0].field, 'a');
});

test('computeDelta · fields[] restricts scope + preserves order', () => {
  const r = computeDelta(
    { a: 1, b: 2, c: 3 },
    { a: 9, b: 8, c: 7 },
    ['c', 'a'],
  );
  assert.deepEqual(r.map((d) => d.field), ['c', 'a']);
});

test('normalizeValue · unknown falls through', () => {
  assert.equal(normalizeValue('plain'), 'plain');
  assert.equal(normalizeValue(42), 42);
  assert.equal(normalizeValue(null), null);
  assert.equal(normalizeValue(undefined), undefined);
});

// ═════════════════════════ TIER B · source-truth guards ═════════════════════════

const STRUCTURED_MJS = readFileSync(join(ROOT, 'src/lib/audit/structured-meta.mjs'), 'utf8');
const STRUCTURED_DMTS = readFileSync(join(ROOT, 'src/lib/audit/structured-meta.d.mts'), 'utf8');
const AUDIT_TS = readFileSync(join(ROOT, 'src/lib/audit.ts'), 'utf8');

test('structured-meta.mjs exports emitStructuredAudit', () => {
  assert.match(STRUCTURED_MJS, /export\s+async\s+function\s+emitStructuredAudit\b/);
});

test('delta.mjs exports computeDelta (single home · no re-export drift)', () => {
  const deltaMjs = readFileSync(join(ROOT, 'src/lib/audit/delta.mjs'), 'utf8');
  assert.match(deltaMjs, /export\s+function\s+computeDelta\b/);
  // Guard: structured-meta.mjs must NOT re-export computeDelta (would create
  // duplicate-symbol drift flagged by pandora atlas).
  assert.doesNotMatch(STRUCTURED_MJS, /export\s+(const|function)\s+computeDelta\b/);
});

test('structured-meta.d.mts declares AuditMetaKind union + StructuredAuditEntry', () => {
  assert.match(STRUCTURED_DMTS, /export\s+type\s+AuditMetaKind\s*=/);
  assert.match(STRUCTURED_DMTS, /'PROFILE'/);
  assert.match(STRUCTURED_DMTS, /'NETWORK_ACCOUNT'/);
  assert.match(STRUCTURED_DMTS, /'OFFER'/);
  assert.match(STRUCTURED_DMTS, /export\s+type\s+StructuredAuditEntry\s*=/);
  assert.match(STRUCTURED_DMTS, /export\s+declare\s+function\s+emitStructuredAudit\b/);
});

test('delta.d.mts declares computeDelta type', () => {
  const deltaDmts = readFileSync(join(ROOT, 'src/lib/audit/delta.d.mts'), 'utf8');
  assert.match(deltaDmts, /export\s+declare\s+function\s+computeDelta\b/);
});

test('audit.ts unchanged shape · exports audit + ipFromRequest · backward-compat preserved', () => {
  assert.match(AUDIT_TS, /export\s+async\s+function\s+audit\s*\(/);
  assert.match(AUDIT_TS, /export\s+function\s+ipFromRequest\s*\(/);
  assert.match(AUDIT_TS, /export\s+type\s+AuditEntry\s*=/);
});

test('12 emit sites migrated · action-string presence · uses emitStructuredAudit', () => {
  const sites = [
    ['src/lib/affiliate-profile/handover.ts',                              'AFFILIATE_PROFILE.HANDOVER'],
    ['src/lib/affiliate-profile/handover.ts',                              'AFFILIATE_PROFILE.RETURN'],
    ['src/app/api/affiliate-profiles/[id]/route.ts',                       'AFFILIATE_PROFILE.UPDATE'],
    ['src/app/api/affiliate-accounts/[id]/route.ts',                       'AFFILIATE_NETWORK_ACCOUNT.UPDATE'],
    ['src/app/api/affiliate-profiles/[id]/archive/route.ts',               'AFFILIATE_PROFILE.ARCHIVE'],
    ['src/app/api/affiliate-accounts/[id]/reveal-password/route.ts',       'ACCOUNT.PASSWORD_REVEAL'],
    ['src/app/api/affiliate-accounts/route.ts',                            'AFFILIATE_NETWORK_ACCOUNT.CREATE'],
    ['src/app/api/affiliate-profiles/route.ts',                            'AFFILIATE_PROFILE.CREATE'],
    ['src/app/api/participations/[id]/route.ts',                           'PARTICIPATION.UPDATE'],
    ['src/app/api/participations/[id]/route.ts',                           'PARTICIPATION.SOFT_DELETE'],
    ['src/app/api/participations/[id]/route.ts',                           'PARTICIPATION.DELETE'],
    ['src/app/api/offers/[id]/participations/route.ts',                    'PARTICIPATION.CREATE'],
  ];
  for (const [rel, action] of sites) {
    const src = readFileSync(join(ROOT, rel), 'utf8');
    assert.ok(
      src.includes(`emitStructuredAudit`) && src.includes(action),
      `${rel} must migrate to emitStructuredAudit for action ${action}`,
    );
    // Each migrated site MUST NOT still call the legacy audit() with the same action
    // string in the same file · this catches half-migrations.
    const legacyRe = new RegExp(`await\\s+audit\\s*\\([\\s\\S]*?action:\\s*['\"]${action.replace(/\./g, '\\.')}['\"]`, 'm');
    assert.ok(
      !legacyRe.test(src),
      `${rel} still has legacy audit(...) call for action ${action}`,
    );
  }
});

test('kind cascade PATCH wired · emits AFFILIATE_OFFER.NETWORK_* via structured helper', () => {
  const src = readFileSync(join(ROOT, 'src/app/api/offers/[id]/route.ts'), 'utf8');
  assert.match(src, /cascadeNetworkKindOnOfferChange\b/, 'imports cascade helper');
  assert.match(src, /emitStructuredAudit\b/, 'imports structured audit');
  assert.match(src, /AFFILIATE_OFFER\.NETWORK_CHANGED_CASCADE/);
  assert.match(src, /AFFILIATE_OFFER\.NETWORK_CHANGED_NO_CASCADE/);
  assert.match(src, /AFFILIATE_OFFER\.NETWORK_CLEARED/);
  assert.match(src, /\$transaction\s*\(\s*async/, 'update + cascade wrapped in $transaction');
});

test('sidecar parity · .mjs + .d.mts pairs for kỳ 4 α mints', () => {
  const pairs = [
    'src/lib/affiliate-account/network-resolver',
    'src/lib/affiliate-offers/kind-cascade',
    'src/lib/audit/structured-meta',
    'src/lib/audit/delta',
    'src/lib/audit/offer-history',
  ];
  for (const stem of pairs) {
    readFileSync(join(ROOT, `${stem}.mjs`), 'utf8'); // throws if missing
    readFileSync(join(ROOT, `${stem}.d.mts`), 'utf8');
  }
});
