// kt-aac-list-tablist (K-AFFPROFILE-PAGES-V2 · kỳ 3 · γ (w-app-g) · 2026-09-15)
// UNION bump · K-MONEY-ε HF-2 follow-up (D444 caller contract ε.6.1 · 2026-09-20):
// "Tất cả" tab prepended by the list client · default activeKey 'all' ·
// count = Σ networks · union rows dedupe by id · both kind columns in 'all'.
//
// Source-truth guards for `/affiliate-accounts` list page (D441 tablist by
// Network · empty-workspace fallback · marketplace vs self-hosted col
// divergence · usage-desc + alpha tiebreak ordering).
//
// RED→GREEN proof (see SHIP §Tests):
//   RED · drop `groupAccountsByResolvedNetwork` grouping call from page.tsx
//         → "list page groups accounts via resolver helper" fails.
//   GREEN · revert.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const LIST_TSX = join(ROOT, 'src', 'app', '(dash)', 'affiliate-accounts', 'page.tsx');
const LIST_CLIENT = join(ROOT, 'src', 'app', '(dash)', 'affiliate-accounts', 'AffiliateAccountsListClient.tsx');
const SKIN_CSS = join(ROOT, 'src', 'app', '(dash)', 'affiliate-accounts', 'affiliate-accounts-v3.css');

const listSrc = readFileSync(LIST_TSX, 'utf8');
const listClient = readFileSync(LIST_CLIENT, 'utf8');
const skinCss = readFileSync(SKIN_CSS, 'utf8');

/* ══════════ Tablist wiring ══════════ */

test('list page groups accounts via resolver helper (D441 tablist by Network)', () => {
  assert.match(listSrc, /groupAccountsByResolvedNetwork/,
    'page.tsx must call groupAccountsByResolvedNetwork from @/lib/affiliate-account/network-resolver.mjs');
});

test('list page sorts networks usage-desc with alphabetical tiebreak (Q-AAP-03 phán)', () => {
  assert.match(listSrc, /b\.count\s*-\s*a\.count\s*\|\|\s*a\.displayName\.localeCompare\(b\.displayName\)/,
    'sort predicate must compare count DESC then displayName ASC');
});

test('list client consumes NetworkTablist from shared component barrel', () => {
  assert.match(listClient, /from ['"]@\/components\/master-data-detail['"]/);
  assert.match(listClient, /\bNetworkTablist\b/);
});

/* ══════════ Kind-based column divergence (marketplace vs self-hosted) ══════════ */

test('client renders "Program (Offer)" column in self-hosted tab (and in "Tất cả")', () => {
  assert.match(listClient, /Program \(Offer\)/, 'header "Program (Offer)" required per Canvas 2 self-hosted preview');
  assert.match(listClient, /const showOfferCol = isAll \|\| isSelfHostedNetwork;/,
    'offer col gated on isSelfHostedNetwork flag · forced on for "Tất cả"');
  assert.match(listClient, /\{showOfferCol \? <th[^>]*>Program \(Offer\)<\/th> : null\}/);
});

test('client renders "Payout method" column in marketplace tab (and in "Tất cả")', () => {
  assert.match(listClient, /Payout method/, 'marketplace col header per Canvas 2 spec:239-241');
  assert.match(listClient, /const showPayoutCol = isAll \|\| !isSelfHostedNetwork;/,
    'payout col rendered when !isSelfHostedNetwork · forced on for "Tất cả"');
  assert.match(listClient, /\{showPayoutCol \? <th[^>]*>Payout method<\/th> : null\}/);
});

/* ══════════ "Tất cả" caller contract (ε.6.1 · D444) ══════════ */

test('client prepends "Tất cả" tab first with key all · hueSlug all (ε.6.1 caller contract)', () => {
  assert.match(listClient, /const ALL_KEY = ['"]all['"];/);
  assert.match(
    listClient,
    /const tabs = useMemo<NetworkTab\[\]>\(\s*\(\) => \[\s*\{\s*key: ALL_KEY,\s*displayName: ['"]Tất cả['"],/,
    '"Tất cả" object must be the FIRST element of the tabs array',
  );
  assert.match(listClient, /hueSlug: ['"]all['"],/);
  assert.match(listClient, /\},\s*\.\.\.networks,\s*\],\s*\[networks\],\s*\);/,
    'networks spread AFTER the "Tất cả" object');
  assert.match(listClient, /<NetworkTablist\s+networks=\{tabs\}/, 'NetworkTablist consumes tabs (not raw networks)');
});

test('"Tất cả" count is Σ networks[].count', () => {
  assert.match(listClient, /count: networks\.reduce\(\(sum, n\) => sum \+ n\.count, 0\),/);
});

test('default activeKey is "all"', () => {
  assert.match(listClient, /useState<string>\(ALL_KEY\)/);
  assert.doesNotMatch(listClient, /const firstKey = networks\[0\]/, 'legacy firstKey default removed');
});

test('"Tất cả" body rows = union of every network in networks order · dedupe by id', () => {
  assert.match(listClient, /if \(!isAll\) return rowsByNetwork\[activeKey\] \?\? \[\];/);
  assert.match(listClient, /const seen = new Set<number>\(\);[\s\S]*?for \(const n of networks\) \{[\s\S]*?rowsByNetwork\[n\.key\][\s\S]*?if \(seen\.has\(a\.id\)\) continue;/);
});

test('"Tất cả" summary lists every network · hero tile keys data-net="all" neutral token', () => {
  assert.match(listClient, /\.filter\(\(n\) => isAll \|\| n\.key !== activeKey\)/);
  assert.match(skinCss, /\.aac-net-hero-icon\[data-net="all"\]\s*\{\s*background:\s*var\(--aac-net-all\)/);
});

test('empty-workspace fallback precedes tablist (0 accounts ⇒ illustration + CTA · no lone "Tất cả" chip)', () => {
  const fallbackIdx = listClient.indexOf('totalAccounts === 0');
  const tablistIdx = listClient.indexOf('<NetworkTablist');
  assert.ok(fallbackIdx > 0 && tablistIdx > 0 && fallbackIdx < tablistIdx,
    'the totalAccounts === 0 early return must come before the NetworkTablist render');
});

test('client renders KindTag component (R-COMP-04(d) [data-kind])', () => {
  assert.match(listClient, /<KindTag\s+variant=['"]aac['"]\s+kind=/);
  assert.match(skinCss, /\.aac-kind-tag\[data-kind="marketplace"\]/);
  assert.match(skinCss, /\.aac-kind-tag\[data-kind="self-hosted"\]/);
});

/* ══════════ Empty-workspace fallback (-5e Fix #5) ══════════ */

test('list client renders .aac-empty-fallback when totalAccounts === 0', () => {
  assert.match(listClient, /aac-empty-fallback/);
  assert.match(listClient, /totalAccounts\s*===\s*0/);
  assert.match(skinCss, /\.aac-empty-fallback\s*\{/);
});

test('empty fallback CTA links to /affiliate-profiles (per Canvas 2 empty state)', () => {
  assert.match(listClient, /href=['"]\/affiliate-profiles['"]/);
});

/* ══════════ Filter row (INSIDE tab body per Q-84-09) ══════════ */

test('client renders 4 filter chips (all · approved · pending · rejected)', () => {
  for (const label of ['Tất cả', 'Approved', 'Pending', 'Rejected']) {
    assert.ok(listClient.includes(label), `filter chip "${label}" required`);
  }
});

test('search input scoped to active tab (D441 semantic)', () => {
  assert.match(listClient, /placeholder=['"]T\u00ecm theo profile.*email/);
});

/* ══════════ Summary row (bottom of active tab) ══════════ */

test('summary row prints active-network persona count + other-tab links', () => {
  assert.match(listClient, /aac-summary-row/);
  assert.match(listClient, /Tab kh\u00e1c:/);
});

/* ══════════ Route CSS · tablist token consumption ══════════ */

test('route CSS keys 7 network hues on .aac-tab-icon[data-net]', () => {
  for (const net of ['impact', 'cj', 'shareasale', 'everbee', 'uppromote', 'rewardful', 'goaffpro']) {
    assert.match(
      skinCss,
      new RegExp(`\\.aac-tab-icon\\[data-net="${net}"\\]\\s*\\{\\s*background:\\s*var\\(--aac-net-${net}\\)`),
      `tab-icon[data-net="${net}"] must consume --aac-net-${net}`,
    );
  }
});

test('route CSS uses tokens for brand colors (only #fff white allowed as text-on-color fallback)', () => {
  // theme-guard §1g HARD forbids hex primitives in .tsx/.ts (not .css) ·
  // kỳ 2 aod route CSS uses #fff + a few gradient stops · match that discipline.
  // Whitelist: #fff / #ffffff (text-on-colored-tile fallback).
  const hexPropValue = /(?:background|color|border-color|box-shadow)\s*:\s*[^;]*#[0-9a-fA-F]{3,6}/g;
  const raw = skinCss.match(hexPropValue) ?? [];
  const nonWhite = raw.filter((m) => !/#f{3}\b|#f{6}\b/i.test(m));
  assert.equal(nonWhite.length, 0,
    `route CSS should only use #fff as raw hex (all other brand colors via --aac-* tokens); found non-white: ${JSON.stringify(nonWhite)}`);
});
