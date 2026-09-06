// K-ADS-SCANNER-UX-EXTRACT · CP-4 · M21 · VIP chip visibility per (mode, view).
//
// D360: VIP chip visible only when the current (mode, view) supports the VIP semantic
// (advertiser aggregation). Concretely:
//   mode='domain'     view='advertisers' → VIP visible
//   mode='advertiser' view='ads'         → VIP visible
//   other combinations                    → VIP hidden

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const CONTAINER = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', 'AdsScannerClient.tsx');

const src = readFileSync(CONTAINER, 'utf8');

test('vip-visibility · StatusChipRow chips filtered by isVipVisible(mode, view)', () => {
  // Container must filter VIP chip out when isVipVisible returns false.
  assert.match(
    src,
    /STATUS_TABS\.filter\(\(c\)\s*=>\s*c\.v\s*!==\s*'vip'\s*\|\|\s*isVipVisible\(mode,\s*view\)\)/,
    'container must filter STATUS_TABS by isVipVisible predicate on VIP chip',
  );
});

test('vip-visibility · isVipVisible fn covers both semantic pairs', () => {
  const fnBody = src.match(/function\s+isVipVisible[\s\S]*?^}/m);
  assert.ok(fnBody, 'isVipVisible body extractable');
  // Domain mode + advertisers view = visible
  assert.match(fnBody[0], /mode === 'domain'[\s\S]{0,80}view === 'advertisers'/);
  // Advertiser mode fallback = 'ads' view
  assert.match(fnBody[0], /view === 'ads'/);
});
