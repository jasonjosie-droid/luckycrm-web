// K-ADS-SCANNER-UX-EXTRACT · CP-3 · H17 EN mode labels GUARD.
//
// Jason 06/09 explicit: "Không rename, tôi ghi nhầm" — scan mode labels stay EN.
// GUARD: "Scan by Ads" + "Scan by Advertiser" literals present in ScanForm.tsx.
// Any Vietnamese translation attempt (Quét theo …) = FIX.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const SCAN_FORM = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'ScanForm.tsx');

const src = readFileSync(SCAN_FORM, 'utf8');

test('mode-labels · "Scan by Ads" literal present', () => {
  assert.match(src, /Scan by Ads/, 'H17: "Scan by Ads" mode label must be exact EN literal');
});

test('mode-labels · "Scan by Advertiser" literal present', () => {
  assert.match(src, /Scan by Advertiser/, 'H17: "Scan by Advertiser" mode label must be exact EN literal');
});

test('mode-labels · no Vietnamese "Quét theo" translation attempt', () => {
  assert.doesNotMatch(src, /Quét theo/, 'H17: Vietnamese translation of scan mode label forbidden');
});

test('mode-labels · primary CTA button renamed "Scan tất cả" → "Scan"', () => {
  // Primary Scan button label per Jason 06/09 renamed to single-word.
  assert.match(src, />Scan</, 'Scan CTA must exist as ">Scan<" text');
  // Strip comments so the historical-note mention in the header comment doesn't false-positive.
  const stripped = src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  assert.doesNotMatch(stripped, /Scan tất cả/, 'Old "Scan tất cả" label must be removed from executable JSX (renamed to "Scan")');
});
