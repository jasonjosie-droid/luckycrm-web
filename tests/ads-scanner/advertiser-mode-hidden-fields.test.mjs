// K-ADS-SCANNER-UX-EXTRACT · CP-4 · H16 · UNMOUNT (not disabled, not display:none).
//
// Verify: at mode='advertiser', 5 form fields are UNMOUNTED (not rendered) —
//   Format select · Giới hạn select · Country select · Từ ngày · Đến ngày ·
//   Advanced drawer trigger.
//
// The ScanForm gates conditionally via `isDomain` variable — check that the
// AdvancedDrawer + DateRangeRow are rendered only inside the `{isDomain && ...}`
// block. `{!isDomain && ...}` branch must NOT render any of these.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const SCAN_FORM = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'ScanForm.tsx');

const src = readFileSync(SCAN_FORM, 'utf8');

test('advertiser-mode · AdvancedDrawer + DateRangeRow rendered ONLY under {isDomain && ...}', () => {
  const domainBlockMatch = src.match(/isDomain\s*&&\s*\(\s*<>[\s\S]*?<\/>/);
  assert.ok(domainBlockMatch, 'ScanForm must have {isDomain && (<>...</>)} block');
  const block = domainBlockMatch[0];
  assert.match(block, /<AdvancedDrawer\b/, 'AdvancedDrawer must be inside isDomain branch');
  assert.match(block, /<DateRangeRow\b/, 'DateRangeRow must be inside isDomain branch');
});

test('advertiser-mode · {!isDomain && ...} branch does NOT render Format/Giới hạn/Country/Date/Advanced', () => {
  // Extract the !isDomain block (advertiser mode helper text).
  const nonDomainMatch = src.match(/!isDomain\s*&&\s*\(\s*<div[\s\S]*?<\/div>\s*\)/);
  assert.ok(nonDomainMatch, 'ScanForm must have {!isDomain && (<div>...</div>)} block');
  const block = nonDomainMatch[0];
  assert.doesNotMatch(block, /<AdvancedDrawer\b/, 'AdvancedDrawer forbidden at mode=advertiser');
  assert.doesNotMatch(block, /<DateRangeRow\b/, 'DateRangeRow forbidden at mode=advertiser');
  assert.doesNotMatch(block, /Format/, 'Format select forbidden at mode=advertiser');
  assert.doesNotMatch(block, /Giới hạn/, 'Giới hạn select forbidden at mode=advertiser');
  assert.doesNotMatch(block, /Country/, 'Country select forbidden at mode=advertiser');
});

test('advertiser-mode · no `disabled=` guard workaround for hidden fields (H16 UNMOUNT, not disable)', () => {
  // Historical form used `disabled={mode === 'advertiser'}` on Format/date/country inputs.
  // CP-3 refactored to UNMOUNT via conditional render; ScanForm must NOT bring back the
  // disabled-shortcut on those fields.
  const disabledOnMode = src.match(/disabled=\{[^}]*mode\s*===\s*'advertiser'/);
  assert.equal(disabledOnMode, null, 'disabled={mode==="advertiser"} shortcut forbidden — UNMOUNT via isDomain gate');
});
