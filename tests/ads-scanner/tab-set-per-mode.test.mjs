// K-ADS-SCANNER-UX-EXTRACT · CP-4 · D360 tab set per mode.
//
// Contract:
//   mode='domain'     → tabs [advertisers, sessions]; default view='advertisers'
//   mode='advertiser' → tabs [ads, domains, sessions]; default view='ads'
//   Sessions tab available at both modes.
//   Mode toggle DISABLED when scanning=true (M3).
//   Mode flip resets: view (→ per-mode default) · selection · advertiserFilter ·
//                     ads/domainsAgg/advertisersAgg (results semantically incompatible cross-mode).
//   Keep: statusMode/sortDir/pageSize/searchFilter (user preferences).
//   Auto-shift statusMode='vip' → 'all' when new (mode, view) doesn't support VIP.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const VIEW_TAB = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'ViewTabRow.tsx');
const CONTAINER = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', 'AdsScannerClient.tsx');
const SCAN_FORM = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'ScanForm.tsx');

const viewTabSrc = readFileSync(VIEW_TAB, 'utf8');
const containerSrc = readFileSync(CONTAINER, 'utf8');
const scanFormSrc = readFileSync(SCAN_FORM, 'utf8');

test('tab-set · viewsForMode(domain) = [advertisers, sessions]', () => {
  assert.match(viewTabSrc, /mode === 'domain'\s*\?\s*\[\s*'advertisers'\s*,\s*'sessions'\s*\]/);
});

test('tab-set · viewsForMode(advertiser) = [ads, domains, sessions]', () => {
  assert.match(viewTabSrc, /\[\s*'ads'\s*,\s*'domains'\s*,\s*'sessions'\s*\]/);
});

test('tab-set · defaultViewForMode(domain) = advertisers · (advertiser) = ads', () => {
  assert.match(viewTabSrc, /mode === 'domain'\s*\?\s*'advertisers'\s*:\s*'ads'/);
});

test('tab-set · container initial view = defaultViewForMode("domain") (advertisers)', () => {
  assert.match(containerSrc, /useState<View>\(\(\) => defaultViewForMode\('domain'\)\)/);
});

test('tab-set · mode flip drops ads/domainsAgg/advertisersAgg + selection + advertiserFilter', () => {
  const switchModeMatch = containerSrc.match(/function\s+switchMode\s*\([\s\S]*?^\s{2}\}/m);
  assert.ok(switchModeMatch, 'switchMode function must exist');
  const body = switchModeMatch[0];
  for (const setter of ['setAds([])', 'setDomainsAgg([])', 'setAdvertisersAgg([])', 'setSelected(new Set())', "setAdvertiserFilter('')"]) {
    assert.match(body, new RegExp(setter.replace(/[()[\]']/g, '\\$&')), `switchMode must call ${setter}`);
  }
});

test('tab-set · mode flip KEEPS sortDir/pageSize/searchFilter (user prefs) · statusMode only touched by VIP guard', () => {
  const switchModeMatch = containerSrc.match(/function\s+switchMode\s*\([\s\S]*?^\s{2}\}/m);
  const body = switchModeMatch[0];
  for (const setter of ['setSortDir', 'setPageSize', 'setSearchFilter']) {
    assert.doesNotMatch(body, new RegExp(setter + '\\('), `switchMode must NOT reset ${setter} (user pref)`);
  }
  // setStatusMode may appear ONCE (conditional VIP auto-shift · M21) — verify the call
  // is guarded by `if (statusMode === 'vip' && !isVipVisible(...))` and not unconditional.
  const setStatusCalls = (body.match(/setStatusMode\(/g) || []).length;
  assert.ok(setStatusCalls <= 1, `switchMode may call setStatusMode at most once (VIP guard); got ${setStatusCalls}`);
  if (setStatusCalls === 1) {
    assert.match(body, /if\s*\(\s*statusMode === 'vip'[\s\S]*?setStatusMode\(/, 'setStatusMode must be guarded by statusMode==="vip" && !isVipVisible check');
  }
});

test('tab-set · mode flip auto-shifts statusMode="vip" when new (mode,view) lacks VIP', () => {
  const switchModeMatch = containerSrc.match(/function\s+switchMode\s*\([\s\S]*?^\s{2}\}/m);
  const body = switchModeMatch[0];
  assert.match(body, /statusMode === 'vip'/, 'switchMode must check VIP state');
  assert.match(body, /isVipVisible/, 'switchMode must guard via isVipVisible predicate');
});

test('tab-set · M21 · useEffect auto-shifts statusMode="vip" cross-view', () => {
  assert.match(containerSrc, /useEffect[\s\S]{0,120}isVipVisible\(mode, view\)/, 'M21 auto-shift effect required');
});

test('tab-set · M3 · mode toggle DISABLED while scanning=true', () => {
  assert.match(scanFormSrc, /disabled=\{p\.scanning\}/, 'ScanForm mode-toggle TabBtn must be disabled while scanning');
});

test('tab-set · isVipVisible logic: domain+advertisers OR advertiser+ads', () => {
  // Function definition (rest handled at runtime; grep source).
  assert.match(containerSrc, /function\s+isVipVisible/, 'isVipVisible predicate must exist');
  const fnBody = containerSrc.match(/function\s+isVipVisible[\s\S]*?^}/m);
  assert.ok(fnBody, 'isVipVisible body extractable');
  assert.match(fnBody[0], /mode === 'domain'/);
  assert.match(fnBody[0], /view === 'advertisers'/);
  assert.match(fnBody[0], /view === 'ads'/);
});
