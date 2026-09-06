// K-ADS-SCANNER-HF-β · CP-6 · β4 · Filters panel + outbound reusability.
//
// AdsScannerFilters is the always-visible panel replacing the chip-context-
// sensitive StatusModeDetail. It exposes 4 threshold inputs (winnerDays ·
// vipAds · vipDays · vipMinActiveAdvertisers) and is designed as an OUTBOUND
// component (O1 per PLAN §3.5) any scan-tool clone can reuse — the props
// carry the threshold shape only, no ads-scanner-specific coupling.
//
// This test locks: file location · exported symbol · 4 inputs · 4 Vietnamese
// labels · client wires it to state · StatusModeDetail is retired.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const FILTERS = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'AdsScannerFilters.tsx');
const INDEX = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'index.ts');
const CLIENT = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', 'AdsScannerClient.tsx');
const STATUS_MODE_DETAIL = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'StatusModeDetail.tsx');

test('β4 · AdsScannerFilters.tsx exists at the canonical location (O1 outbound file)', () => {
  assert.equal(existsSync(FILTERS), true, `${FILTERS} must exist`);
  const src = readFileSync(FILTERS, 'utf8');
  assert.match(src, /export function AdsScannerFilters/, 'named export AdsScannerFilters present');
  assert.match(src, /export type AdsScannerFiltersProps/, 'exported props type for reusability');
});

test('β4 · AdsScannerFilters props carry the 4 threshold levers + their setters', () => {
  const src = readFileSync(FILTERS, 'utf8');
  for (const key of ['winnerDays', 'vipAds', 'vipDays', 'vipMinActiveAdvertisers']) {
    assert.match(src, new RegExp(`\\b${key}:\\s*string`), `${key} prop declared as string`);
    const setterRe = 'on' + key.charAt(0).toUpperCase() + key.slice(1) + 'Change';
    assert.match(src, new RegExp(`\\b${setterRe}:\\s*\\(v:\\s*string\\)\\s*=>\\s*void`), `${setterRe} setter declared`);
  }
});

test('β4 · panel renders 4 Vietnamese-labeled Field wrappers around number inputs', () => {
  const src = readFileSync(FILTERS, 'utf8');
  const labels = [
    'Winner: ngày hoạt động ≥',
    'VIP: số creative ≥',
    'VIP: số ngày ≥',
    'VIP: min adv khác còn chạy',
  ];
  for (const lbl of labels) {
    assert.ok(src.includes(lbl), `label present: ${lbl}`);
  }
  const fieldCount = (src.match(/<Field\b/g) || []).length;
  assert.equal(fieldCount, 4, `4 <Field> wrappers expected, saw ${fieldCount}`);
  const inputCount = (src.match(/<input\s+type="number"/g) || []).length;
  assert.equal(inputCount, 4, `4 <input type="number"> expected, saw ${inputCount}`);
});

test('β4 · barrel re-exports AdsScannerFilters and no longer re-exports StatusModeDetail', () => {
  const src = readFileSync(INDEX, 'utf8');
  assert.match(src, /export\s*\{\s*AdsScannerFilters\b/, 'AdsScannerFilters exported from barrel');
  assert.doesNotMatch(src, /export\s*\{\s*StatusModeDetail\b/, 'StatusModeDetail no longer exported from barrel');
});

test('β4 · client mounts AdsScannerFilters wired to all 4 threshold state pairs', () => {
  const src = readFileSync(CLIENT, 'utf8');
  assert.match(src, /<AdsScannerFilters\b/, 'client renders <AdsScannerFilters …/>');
  assert.match(src, /winnerDays=\{winnerDays\}/, 'winnerDays wired');
  assert.match(src, /vipAds=\{vipAds\}/, 'vipAds wired');
  assert.match(src, /vipDays=\{vipDays\}/, 'vipDays wired');
  assert.match(src, /vipMinActiveAdvertisers=\{vipMinActiveAdvertisers\}/, 'vipMinActiveAdvertisers wired');
  assert.match(src, /onWinnerDaysChange=\{setWinnerDays\}/, 'winnerDays setter wired');
  assert.match(src, /onVipMinActiveAdvertisersChange=\{setVipMinActiveAdvertisers\}/, 'vipMinActiveAdvertisers setter wired');
});

test('β4 · StatusModeDetail file deleted (dead code sweep · replaced by AdsScannerFilters)', () => {
  assert.equal(existsSync(STATUS_MODE_DETAIL), false, 'StatusModeDetail.tsx must be gone');
});
