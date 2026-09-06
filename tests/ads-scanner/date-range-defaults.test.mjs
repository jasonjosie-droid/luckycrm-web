// K-ADS-SCANNER-UX-EXTRACT · CP-3 · DateRangeRow defaults + preset row a11y.
//
// Contract:
//   - Container initializes startDate = today−7, endDate = today via adsScannerDaysAgo(7) / adsScannerToday()
//   - Preset row renders 4 buttons: Hôm nay · 7 ngày · 30 ngày · 90 ngày
//   - Preset group carries `role="group"` + `aria-label="Chọn nhanh khoảng ngày"`
//   - Each preset button carries `aria-pressed`

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const CONTAINER = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', 'AdsScannerClient.tsx');
const DR_ROW    = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'DateRangeRow.tsx');

const container = readFileSync(CONTAINER, 'utf8');
const drRow = readFileSync(DR_ROW, 'utf8');

test('date-range · container initializes startDate = today-7 via adsScannerDaysAgo(7)', () => {
  assert.match(container, /useState\(\(\) => adsScannerDaysAgo\(7\)\)/, 'startDate initial must call adsScannerDaysAgo(7)');
});

test('date-range · container initializes endDate = today via adsScannerToday()', () => {
  assert.match(container, /useState\(\(\) => adsScannerToday\(\)\)/, 'endDate initial must call adsScannerToday()');
});

test('date-range · preset row has 4 buttons (Hôm nay · 7 ngày · 30 ngày · 90 ngày)', () => {
  for (const label of ['Hôm nay', '7 ngày', '30 ngày', '90 ngày']) {
    assert.match(drRow, new RegExp(label.replace(/ /g, '\\s')), `preset button "${label}" missing`);
  }
});

test('date-range · preset row a11y: role=group + aria-label + aria-pressed per button', () => {
  assert.match(drRow, /role="group"/, 'preset row missing role="group"');
  assert.match(drRow, /aria-label="Chọn nhanh khoảng ngày"/, 'preset row missing aria-label');
  assert.match(drRow, /aria-pressed=/, 'preset button missing aria-pressed');
});

test('date-range · type=date native input (K1 anchor · .lp-input w-full)', () => {
  const dateInputs = drRow.match(/type="date"/g) || [];
  assert.ok(dateInputs.length >= 2, `expected ≥2 type="date" inputs (Từ ngày + Đến ngày), got ${dateInputs.length}`);
  assert.match(drRow, /lp-input w-full/, 'K1 anchor: .lp-input w-full class family required');
});
