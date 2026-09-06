// K-ADS-SCANNER-UX-EXTRACT · CP-3 · UPPERCASE data-table headers per L2 (page h1/nav/tabs/chips KEEP Title Case).
//
// GUARD: every `<th ...>` in ads-scanner data table subcomponents (AdsFlatView,
// DomainsAggView, AdvertisersAggView, SessionsView) must emit uppercase-only text
// (allowed extras: /, digits, punctuation). Title-case leak = FIX.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
// CP-4 · D360 removed AdvertisersAggView (unused post-tab-reshape); replaced by
// AdvertisersAccordionView (7-col parent · UPPERCASE headers assertion still applies).
const FILES = [
  'AdsFlatView.tsx',
  'DomainsAggView.tsx',
  'AdvertisersAccordionView.tsx',
  'SessionsView.tsx',
].map((f) => join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', f));

// Match <th ...>TEXT</th> and <th ...>TEXT<button/><span/> etc — capture first
// text node between opening tag and either closing </th> or nested element open.
const TH_TEXT_RE = /<th\b[^>]*>\s*([^<{]+?)\s*(?=<|$)/g;

test('column-headers · every ads-scanner <th> emits UPPERCASE-only text', () => {
  const bad = [];
  for (const path of FILES) {
    const src = readFileSync(path, 'utf8');
    let m;
    TH_TEXT_RE.lastIndex = 0;
    while ((m = TH_TEXT_RE.exec(src)) !== null) {
      const text = m[1].trim();
      if (!text) continue;
      // Allow the whole label to be uppercase or non-letter (·, digits, punctuation).
      // Extract letters only for case check; allow diacritics via Unicode class.
      const letters = text.replace(/[^\p{L}]/gu, '');
      if (letters && letters !== letters.toUpperCase()) {
        bad.push({ file: path.split('_components').pop(), text });
      }
    }
  }
  assert.equal(bad.length, 0, `Title-case headers found: ${JSON.stringify(bad, null, 2)}`);
});

test('column-headers · required labels present in surface (spot check)', () => {
  const aggregate = FILES.map((p) => readFileSync(p, 'utf8')).join('\n');
  for (const label of ['DOMAIN', 'ADVERTISER', 'CREATIVE ID', 'FORMAT', 'HIỂN THỊ LẦN ĐẦU', 'HIỂN THỊ GẦN NHẤT', 'NGÀY', 'CREATIVES', 'FIRST', 'LAST', 'SESSION', 'MODE', 'TARGETS', 'STATUS', 'STARTED', 'DURATION', 'TRAFFIC/MO', 'PREVIEW']) {
    assert.match(aggregate, new RegExp(label.replace(/[/]/g, '\\/')), `label "${label}" missing from ads-scanner tables`);
  }
});
