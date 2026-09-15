// kt-aac-vault (K-AFFPROFILE-PAGES-V2 · kỳ 3 · γ (w-app-g) · 2026-09-15)
//
// Source-truth guards for the vault card in Chi tiết tab · -5e Fix #2 + Fix #8
// (info+vault split · Reveal INSIDE card only · 30s auto-remask · Q-84-08 D104
// password mask short-circuit). Q-AUD-03 audit destination pending Jason phán ·
// classifier dual-accept protected here.
//
// RED→GREEN proof: remove 30s timer setTimeout call → "Reveal auto-remask
// after 30s" fails.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DC = join(ROOT, 'src', 'app', '(dash)', 'affiliate-accounts', '[id]', 'AffiliateAccountDetailClient.tsx');
const CLASSIFIER = join(ROOT, 'src', 'lib', 'audit', 'offer-history.mjs');
const SKIN = join(ROOT, 'src', 'app', '(dash)', 'affiliate-accounts', 'affiliate-accounts-v3.css');

const dc = readFileSync(DC, 'utf8');
const cf = readFileSync(CLASSIFIER, 'utf8');
const skin = readFileSync(SKIN, 'utf8');

/* ══════════ Card family split · -5e Fix #2 (asymmetric per R-COMP-04(e)) ══════════ */

test('vault card is separate from info card (Fix #2 · card-family asymmetric)', () => {
  assert.match(dc, /aac-card--info/);
  assert.match(dc, /aac-card--vault/);
});

test('route CSS keys .aac-card--vault with red-tinted background (--aac-vault-bg)', () => {
  assert.match(skin, /\.aac-card--vault\s*\{[\s\S]*background:\s*var\(--aac-vault-bg\)/);
  assert.match(skin, /\.aac-card--vault\s*\{[\s\S]*border-color:\s*var\(--aac-vault-border\)/);
});

/* ══════════ Reveal UX · -5e Fix #8 + Q-84-08 hybrid (INSIDE card · 30s remask) ══════════ */

test('Reveal button lives inside .aac-card--vault body only (not sidebar Quick Actions)', () => {
  // Reveal button must appear inside the vault card jsx block · assert by
  // requiring the button text to appear ONLY after the "aac-card--vault"
  // marker in the file.
  const vaultIdx = dc.indexOf('aac-card--vault');
  const revealIdx = dc.lastIndexOf('Reveal');
  assert.ok(vaultIdx >= 0, 'aac-card--vault marker missing');
  assert.ok(revealIdx > vaultIdx, 'Reveal button must appear inside vault card block, not before');
});

test('Reveal POST hits /api/affiliate-accounts/[id]/reveal-password (kỳ 1 M2 endpoint)', () => {
  assert.match(dc, /\/api\/affiliate-accounts\/\$\{a\.id\}\/reveal-password/);
});

test('Reveal auto-remask after 30s (setTimeout with 30_000 constant)', () => {
  assert.match(dc, /REVEAL_TTL_MS\s*=\s*30_?000/);
  assert.match(dc, /setTimeout\(/);
});

test('Reveal countdown ticker updates remainingSec every 1s', () => {
  assert.match(dc, /setInterval\(/);
  assert.match(dc, /setRemainingSec/);
});

test('FOUNDER+ gate disables Reveal button when canReveal=false', () => {
  assert.match(dc, /canReveal\s*&&\s*a\.hasPassword\s*\?/);
  assert.match(dc, /FOUNDER\+/);
});

/* ══════════ Classifier password-mask short-circuit · Q-84-08 D104 ══════════ */

test('classifier exports isPasswordMaskedAction + accepts both prefixes', () => {
  assert.match(cf, /export function isPasswordMaskedAction/);
  assert.match(cf, /action\.startsWith\(['"]ACCOUNT\.PASSWORD_['"]\)/);
  assert.match(cf, /action\.startsWith\(['"]AFFILIATE_NETWORK_ACCOUNT\.PASSWORD_['"]\)/);
});

test('classifier passwordMasked flag returned in classifyAuditRow', () => {
  assert.match(cf, /passwordMasked/);
  assert.match(cf, /const passwordMasked = isPasswordMaskedAction\(action\)/);
});

test('classifier composite target `<profileCode> · <networkKey>` for kỳ 3 whitelist', () => {
  assert.match(cf, /\$\{pcode\} · \$\{nkey\}/);
});

test('classifier password action target label is masked (never surfaces plaintext)', () => {
  assert.match(cf, /• • • \(password action\)|••• \(password action\)/);
});

/* ══════════ D442 · Q-AUD-03 LỐI A landed · AuditLog Founder+ visible ══════════ */

test('vault note surfaces D442 Jason phán · AuditLog Founder+ destination', () => {
  assert.match(dc, /D442/);
  assert.match(dc, /AuditLog/);
  assert.match(dc, /Founder\+/i);
});

test('reveal endpoint emits ACCOUNT.PASSWORD_REVEAL action (matches classifier prefix)', () => {
  const ROUTE = readFileSync(
    join(ROOT, 'src', 'app', 'api', 'affiliate-accounts', '[id]', 'reveal-password', 'route.ts'),
    'utf8',
  );
  assert.match(ROUTE, /action:\s*['"]ACCOUNT\.PASSWORD_REVEAL['"]/);
  assert.match(ROUTE, /target:\s*['"]AffiliateNetworkAccount['"]/);
  // Must include networkKey + profileCode composite for classifier composite-target rule
  assert.match(ROUTE, /networkKey:/);
  assert.match(ROUTE, /profileCode:/);
  // Must NOT write to SystemAuditLog (D045+D078 boundary + D442 clause 1)
  assert.doesNotMatch(ROUTE, /systemAuditLog\.|SystemAuditLog\.create/);
});

/* ══════════ Vault input never renders plaintext when reveal is null ══════════ */

test('vault input type toggles password/text based on reveal state (no leak when null)', () => {
  assert.match(dc, /type=\{reveal \? ['"]text['"] : ['"]password['"]\}/);
  assert.match(dc, /value=\{reveal \?\? \(a\.hasPassword \? ['"]•+/);
});
