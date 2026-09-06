// K-ADS-SCANNER-HF-β · CP-6 · β3 · Chip set narrowed to 3 members.
//
// D367 drops the pre-HF-β 'active' (Đang chạy) chip — the thresholds are now
// surfaced in the always-visible Filters panel. StatusMode union + STATUS_TABS
// must reflect that; the localStorage migration in AdsScannerClient.tsx makes
// returning users with a persisted 'active' selection land on 'all'.
//
// Grep-based per Ⓜ3 · attribute-scoped where relevant per Ⓜ4 CP-3 precedent.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const TYPES = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'types.ts');
const CLIENT = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', 'AdsScannerClient.tsx');

const types = readFileSync(TYPES, 'utf8');
const client = readFileSync(CLIENT, 'utf8');

test('β3 · StatusMode union is exactly all | winner | vip (no active)', () => {
  assert.match(
    types,
    /export type StatusMode\s*=\s*'all'\s*\|\s*'winner'\s*\|\s*'vip'/,
    'StatusMode narrowed to the 3-member set',
  );
  assert.doesNotMatch(types, /export type StatusMode\s*=[^;]*'active'/, "'active' must not appear in the StatusMode union");
});

test('β3 · STATUS_TABS lists 3 chips (all · winner · vip) with the expected hue slots', () => {
  const tabsMatch = types.match(/STATUS_TABS[\s\S]*?=\s*\[([\s\S]*?)\];/);
  assert.ok(tabsMatch, 'STATUS_TABS export must exist');
  const tabsBody = tabsMatch[1];
  const entries = tabsBody.split('\n').filter((line) => /\{\s*v:\s*'/.test(line));
  assert.equal(entries.length, 3, `expected 3 chip entries, saw ${entries.length}`);
  assert.match(tabsBody, /v:\s*'all'/, 'all chip present');
  assert.match(tabsBody, /v:\s*'winner'[^}]+hueSlot:\s*'green'/, 'winner chip carries green hueSlot');
  assert.match(tabsBody, /v:\s*'vip'[^}]+hueSlot:\s*'violet'/, 'vip chip carries violet hueSlot');
  assert.doesNotMatch(tabsBody, /v:\s*'active'/, "'active' chip entry must be gone");
});

test('β3 · client migrates persisted statusMode="active" → "all" on load (PLAN §9 R5)', () => {
  // The migration lives in the useState initializer for statusMode. Grep the
  // block that reads localStorage and asserts the 'winner'/'vip' allow-list;
  // absence of an 'active' branch = safe fallback to 'all'.
  const initMatch = client.match(/useState<StatusMode>\(\(\)\s*=>\s*\{[\s\S]*?\}\)/);
  assert.ok(initMatch, 'statusMode useState initializer with function must exist');
  const initBody = initMatch[0];
  assert.match(initBody, /localStorage\.getItem\('ads-scanner-status-mode'\)/, 'reads persisted key');
  assert.match(initBody, /'winner'\s*\|\|\s*persisted\s*===\s*'vip'/, 'allow-list gates winner + vip only');
  assert.doesNotMatch(initBody, /persisted\s*===\s*'active'/, "no 'active' branch — falls through to 'all'");
});

test('β3 · client no longer sends activeDays as a query param or dependency', () => {
  assert.doesNotMatch(client, /\bactiveDays\b/, "'activeDays' state + query param + effect dep must be fully removed");
});
