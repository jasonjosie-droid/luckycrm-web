// K-ADS-SCANNER-HF-α · CP-3 · A9 date DD-MM-YYYY + A8 button UPPERCASE.
//
// Two orthogonal invariants bundled — both cheap grep-based guards per Ⓜ3.
// Splitting them would double the test-file count without adding signal, so
// they share one file with two-suite structure.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const ADS_SCANNER_DIR = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner');
const FORMAT = join(ROOT, 'src', 'lib', 'format.ts');
const HELPERS = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'helpers.ts');

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (entry.endsWith('.tsx') || entry.endsWith('.ts')) out.push(full);
  }
  return out;
}

// ─── A9 · Date format DD-MM-YYYY ─────────────────────────────────────────

test('A9 · fmtDateDDMMYYYY exists in src/lib/format.ts as a named export', () => {
  const src = readFileSync(FORMAT, 'utf8');
  assert.match(src, /export function fmtDateDDMMYYYY\(/, 'named export must exist');
});

test('A9 · fmtDateDDMMYYYY signature accepts string | Date | null | undefined', () => {
  const src = readFileSync(FORMAT, 'utf8');
  const bodyMatch = src.match(/export function fmtDateDDMMYYYY\(([\s\S]+?)\)\s*:\s*string\s*\{/);
  assert.ok(bodyMatch, 'signature must declare return type string');
  const params = bodyMatch[1];
  assert.match(params, /string\s*\|\s*Date\s*\|\s*null\s*\|\s*undefined/, 'params must union string|Date|null|undefined');
});

test('A9 · fmtDateDDMMYYYY body: DD-MM-YYYY template with dash separators + zero-pad', () => {
  const src = readFileSync(FORMAT, 'utf8');
  const bodyMatch = src.match(/export function fmtDateDDMMYYYY[\s\S]+?^\}/m);
  assert.ok(bodyMatch, 'function body must exist');
  const body = bodyMatch[0];
  // Zero-pad day + month.
  assert.match(body, /padStart\(2, ?'0'\)/, 'must padStart(2, "0") for day/month');
  // Template order: DD-MM-YYYY.
  assert.match(body, /getDate\(\)[\s\S]+?getMonth\(\)[\s\S]+?getFullYear\(\)/, 'day-then-month-then-year order');
  // Dash separator, not slash.
  assert.match(body, /`\$\{[^}]+\}-\$\{[^}]+\}-\$\{[^}]+\}`/, 'dash-separated template literal');
});

test('A9 · fmtDateDDMMYYYY guard: null / undefined / invalid → em-dash', () => {
  const src = readFileSync(FORMAT, 'utf8');
  const bodyMatch = src.match(/export function fmtDateDDMMYYYY[\s\S]+?^\}/m);
  const body = bodyMatch[0];
  assert.match(body, /if\s*\(!iso\)\s*return\s*'—'/, 'null/undefined → em-dash');
  assert.match(body, /Number\.isNaN\(d\.getTime\(\)\)[\s\S]{0,60}return\s*'—'/, 'invalid Date → em-dash');
});

test('A9 · HIỂN THỊ cell renders route through fmtDateDDMMYYYY (not old formatDateTime / toLocaleString)', () => {
  const anchors = [
    ['_components/AdsFlatView.tsx',              /fmtDateDDMMYYYY\(a\.firstShown\)/],
    ['_components/AdsFlatView.tsx',              /fmtDateDDMMYYYY\(a\.lastShown\)/],
    ['_components/AdvertisersAccordionView.tsx', /fmtDateDDMMYYYY\(adv\.lastShown\)/],
    ['_components/AdvertisersAccordionView.tsx', /fmtDateDDMMYYYY\(ad\.firstShown\)/],
    ['_components/AdvertisersAccordionView.tsx', /fmtDateDDMMYYYY\(ad\.lastShown\)/],
    ['_components/DomainsAggView.tsx',           /fmtDateDDMMYYYY\(d\.firstShown\)/],
    ['_components/DomainsAggView.tsx',           /fmtDateDDMMYYYY\(d\.lastShown\)/],
  ];
  for (const [relPath, pattern] of anchors) {
    const src = readFileSync(join(ADS_SCANNER_DIR, relPath), 'utf8');
    assert.match(src, pattern, `${relPath} must render date via fmtDateDDMMYYYY`);
  }
});

test('A9 · dead `formatDateTime` helper is removed from _components/helpers.ts (unused after migration)', () => {
  const src = readFileSync(HELPERS, 'utf8');
  assert.doesNotMatch(src, /export function formatDateTime/, 'formatDateTime must be dropped');
});

test('A9 · no residual toLocaleString / toLocaleDateString on firstShown/lastShown in ads-scanner cells', () => {
  const RESIDUAL = /(firstShown|lastShown)[^)]*\)\.toLocale(?:Date)?String/;
  const hits = [];
  for (const f of walk(ADS_SCANNER_DIR)) {
    const src = readFileSync(f, 'utf8');
    if (RESIDUAL.test(src)) hits.push(f.replace(ROOT, ''));
  }
  assert.equal(hits.length, 0, `residual toLocaleString on show-dates:\n  ${hits.join('\n  ')}`);
});

// ─── A8 · Button UPPERCASE ────────────────────────────────────────────────

test('A8 · Scan button renders the literal "SCAN" (UPPERCASE), not "Scan"', () => {
  const src = readFileSync(join(ADS_SCANNER_DIR, '_components', 'ScanForm.tsx'), 'utf8');
  assert.match(src, />SCAN</, 'ScanForm must render >SCAN<');
  assert.doesNotMatch(src, />Scan</, 'ScanForm must NOT retain the mixed-case "Scan" label');
});

test('A8 · STOP button (shown during scanning) is UPPERCASE', () => {
  const src = readFileSync(join(ADS_SCANNER_DIR, '_components', 'ScanForm.tsx'), 'utf8');
  assert.match(src, /size=\{14\}\s*\/>\s*STOP/, 'STOP literal follows the stop-icon');
});
