// K-TRAFFIC-V2-γ · columns.ts source-truth guard.
// 17-col count · duplicate key check · TC1-4 keys present · fmtNumber shape · registerLink pull · status derived.
// Assertion target ≥ 12 (§5 test table row 2).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'columns.ts'), 'utf8');

// Extract all `key: '<x>'` values from ENRICHMENT_COLUMNS entries.
function extractColumnKeys(source) {
  const arr = source.match(/ENRICHMENT_COLUMNS:\s*EnrichmentColumn\[\]\s*=\s*\[([\s\S]*?)\];/);
  if (!arr) return [];
  const body = arr[1];
  const keys = [...body.matchAll(/\{\s*key:\s*['"]([a-zA-Z0-9]+)['"]/g)].map((m) => m[1]);
  return keys;
}

test('COL-01 · ENRICHMENT_COLUMNS exported', () => {
  assert.match(SRC, /export const ENRICHMENT_COLUMNS:\s*EnrichmentColumn\[\]/);
});

test('COL-02 · exactly 17 column entries (D387 · Extension parity)', () => {
  const keys = extractColumnKeys(SRC);
  assert.equal(keys.length, 17, `expected 17 columns, got ${keys.length}: ${keys.join(',')}`);
});

test('COL-03 · No duplicate keys', () => {
  const keys = extractColumnKeys(SRC);
  const uniq = new Set(keys);
  assert.equal(uniq.size, keys.length, `duplicate key in ENRICHMENT_COLUMNS: ${keys.join(',')}`);
});

test('COL-04 · TC1/TC2/TC3/TC4 keys all present', () => {
  const keys = extractColumnKeys(SRC);
  for (const k of ['tc1', 'tc2', 'tc3', 'tc4']) {
    assert.ok(keys.includes(k), `missing column key: ${k}`);
  }
});

test('COL-05 · ENRICHMENT_COLUMN_COUNT sentinel = 17', () => {
  assert.match(SRC, /export const ENRICHMENT_COLUMN_COUNT\s*=\s*17/);
});

test('COL-06 · fmtNumber exported · K/M/B compact form', () => {
  assert.match(SRC, /export function fmtNumber\(/);
  assert.match(SRC, /['"]B['"]/);
  assert.match(SRC, /['"]M['"]/);
  assert.match(SRC, /['"]K['"]/);
});

test('COL-07 · fmtNumber null → "—"', () => {
  assert.match(SRC, /if\s*\(n\s*==\s*null\s*\|\|\s*!Number\.isFinite\(n\)\)\s*return\s*['"]—['"]/);
});

test('COL-08 · registerLink column pulls from getRegisterLink (single source · D387)', () => {
  assert.match(SRC, /import\s*\{\s*getRegisterLink\s*\}\s*from\s*['"]\.\/register-link['"]/);
  assert.match(SRC, /getRegisterLink\(row\.network,\s*row\.domain\)/);
});

test('COL-09 · Status column render pulls from row.status (derived from tc-helpers)', () => {
  assert.match(SRC, /key:\s*['"]status['"][\s\S]*?render:.*?row\.status/);
});

test('COL-10 · Category column mode="full-only" (compact 2-card skips category via mode)', () => {
  assert.match(SRC, /key:\s*['"]category['"],\s*label:\s*['"]Category['"],\s*mode:\s*['"]full-only['"]/);
});

test('COL-11 · Advertiser + Creative labels + tooltip anchor D390 45-day window (post K-TRAFFIC-V2-HF-γ-03)', () => {
  // γ-03 renamed labels "NQC (45d)"→"NQC" + "Creative (45d)"→"CAMPs"; 45-day anchor
  // now lives in tooltip text so D390 semantic is preserved via <abbr title=...>.
  assert.match(SRC, /key:\s*['"]advertiser['"][\s\S]{0,200}?label:\s*['"]NQC['"][\s\S]{0,200}?tooltip:\s*['"]data 45 ngày gần nhất['"]/);
  assert.match(SRC, /key:\s*['"]creative['"][\s\S]{0,200}?label:\s*['"]CAMPs['"][\s\S]{0,200}?tooltip:\s*['"]chiến dịch quảng cáo 45 ngày gần nhất['"]/);
});

test('COL-12 · EnrichmentRow interface exported · has tc1..tc4 booleans + status union', () => {
  assert.match(SRC, /export interface EnrichmentRow/);
  assert.match(SRC, /tc1:\s*boolean/);
  assert.match(SRC, /status:\s*['"]READY['"]\s*\|\s*['"]WATCH['"]\s*\|\s*['"]SKIP['"]/);
});

test('COL-13 · ColumnMode union closed at 3 values', () => {
  assert.match(SRC, /export type ColumnMode\s*=\s*['"]both['"]\s*\|\s*['"]full-only['"]\s*\|\s*['"]compact-only['"]/);
});

test('COL-14 · ColumnKey union enumerates all 17 keys', () => {
  const keys = extractColumnKeys(SRC);
  const unionMatch = SRC.match(/export type ColumnKey\s*=([\s\S]*?);/);
  assert.ok(unionMatch, 'ColumnKey union captured');
  for (const k of keys) {
    assert.match(unionMatch[1], new RegExp(`['"]${k}['"]`), `ColumnKey union missing literal '${k}'`);
  }
});

test('COL-15 · fmtNumber has thresholds 1B / 1M / 1K', () => {
  assert.match(SRC, /1_000_000_000/);
  assert.match(SRC, /1_000_000/);
  assert.match(SRC, /1_000/);
});

test('COL-16 · No hardcoded "/traffic-analysis" or "/affiliate-offers" (④ DI DỜI · D148)', () => {
  assert.doesNotMatch(SRC, /\/traffic-analysis/);
  assert.doesNotMatch(SRC, /\/affiliate-offers/);
});
