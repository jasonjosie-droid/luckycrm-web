// K-TRAFFIC-V2-γ · TC1/TC2/TC3/TC4 + deriveStatus source-truth guard.
// tc-helpers.ts là .ts (cấm runtime import từ .mjs). Verify hằng số + logic via readFileSync + regex.
// Assertion target ≥ 24 (§5 test table row 1).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'tc-helpers.ts'), 'utf8');

test('TC-01 · computeTC1 exported', () => {
  assert.match(SRC, /export function computeTC1\(/);
});

test('TC-02 · computeTC1 default windowDays = 45 (D390 anchor)', () => {
  assert.match(SRC, /computeTC1\(adsAdvertiserCount:\s*number,\s*windowDays:\s*number\s*=\s*45\)/);
});

test('TC-03 · computeTC1 guards against non-45 windowDays (D390 GUARD)', () => {
  assert.match(SRC, /if\s*\(windowDays\s*!==\s*45\)\s*return\s*false/);
});

test('TC-04 · computeTC1 threshold >= 2 (D390 SPEC · ≥2 NQC)', () => {
  assert.match(SRC, /adsAdvertiserCount\s*>=\s*2/);
});

test('TC-05 · computeTC1 rejects NaN/negative', () => {
  assert.match(SRC, /Number\.isFinite\(adsAdvertiserCount\)/);
  assert.match(SRC, /adsAdvertiserCount\s*<\s*0/);
});

test('TC-06 · computeTC2 exported · takes TrendInput|null', () => {
  assert.match(SRC, /export function computeTC2\(trend:\s*TrendInput\s*\|\s*null\)/);
});

test('TC-07 · computeTC2 requires ≥ 3 months data', () => {
  assert.match(SRC, /trend\.months\s*<\s*3/);
});

test('TC-08 · computeTC2 pass only on Uptrend + growth > 0', () => {
  assert.match(SRC, /trend\.trend\s*===\s*['"]Uptrend['"]/);
  assert.match(SRC, /trend\.growth\s*>\s*0/);
});

test('TC-09 · computeTC3 exported · nullable commission', () => {
  assert.match(SRC, /export function computeTC3\(commission:\s*CommissionInput\s*\|\s*null\s*\|\s*undefined\)/);
});

test('TC-10 · computeTC3 pass on lifetime (D391 anchor)', () => {
  assert.match(SRC, /commission\.type\s*===\s*['"]lifetime['"]/);
});

test('TC-11 · computeTC3 pass on recurring AND months >= 6 (D391 nâng bar)', () => {
  assert.match(SRC, /commission\.type\s*===\s*['"]recurring['"]/);
  assert.match(SRC, /commission\.months\s*\?\?\s*0\)\s*>=\s*6/);
});

test('TC-12 · computeTC3 default false when neither branch matches', () => {
  // Chuỗi kết thúc "return false" cuối cùng ở computeTC3 (fallback).
  const body = SRC.match(/computeTC3[\s\S]*?deriveStatus/);
  assert.ok(body, 'computeTC3 body captured');
  assert.match(body[0], /return\s+false;\s*\}/);
});

test('TC-13 · computeTC4 exported · OR semantic', () => {
  assert.match(SRC, /export function computeTC4\(enterprise:\s*boolean,\s*subscription:\s*boolean\)/);
  assert.match(SRC, /enterprise\s*\|\|\s*subscription/);
});

test('TC-14 · deriveStatus exported · returns typed union', () => {
  assert.match(SRC, /export function deriveStatus\(input:\s*DerivedStatusInput\)/);
  assert.match(SRC, /:\s*DerivedStatus\s*\{/);
});

test('TC-15 · deriveStatus READY when TC1 && TC2 && TC3', () => {
  assert.match(SRC, /if\s*\(tc1\s*&&\s*tc2\s*&&\s*tc3\)\s*return\s*['"]READY['"]/);
});

test('TC-16 · deriveStatus WATCH when TC1 || TC2', () => {
  assert.match(SRC, /if\s*\(tc1\s*\|\|\s*tc2\)\s*return\s*['"]WATCH['"]/);
});

test('TC-17 · deriveStatus SKIP fallback', () => {
  assert.match(SRC, /return\s*['"]SKIP['"]/);
});

test('TC-18 · TrendInput interface exported', () => {
  assert.match(SRC, /export interface TrendInput/);
  assert.match(SRC, /trend:\s*string/);
  assert.match(SRC, /growth:\s*number/);
  assert.match(SRC, /months:\s*number/);
});

test('TC-19 · CommissionInput interface exported', () => {
  assert.match(SRC, /export interface CommissionInput/);
  assert.match(SRC, /type:\s*string/);
  assert.match(SRC, /months:\s*number\s*\|\s*null/);
});

test('TC-20 · DerivedStatusInput interface exported · 4 booleans', () => {
  assert.match(SRC, /export interface DerivedStatusInput/);
  assert.match(SRC, /tc1:\s*boolean/);
  assert.match(SRC, /tc2:\s*boolean/);
  assert.match(SRC, /tc3:\s*boolean/);
  assert.match(SRC, /tc4:\s*boolean/);
});

test('TC-21 · DerivedStatus union type exported', () => {
  assert.match(SRC, /export type DerivedStatus\s*=\s*['"]READY['"]\s*\|\s*['"]WATCH['"]\s*\|\s*['"]SKIP['"]/);
});

test('TC-22 · Zero I/O — no fetch · no import from node modules', () => {
  assert.doesNotMatch(SRC, /\bfetch\s*\(/);
  assert.doesNotMatch(SRC, /from\s*['"]node:/);
  assert.doesNotMatch(SRC, /import\s+.*from\s*['"]@\/lib\//);
});

test('TC-23 · D390 anchor comment present', () => {
  assert.match(SRC, /D390.*45[- ]day/);
});

test('TC-24 · D391 anchor comment present', () => {
  assert.match(SRC, /D391.*lifetime.*recurring.*6/);
});

test('TC-25 · No 90-day literal (D390 GUARD)', () => {
  assert.doesNotMatch(SRC, /windowDays\s*=\s*90/);
  assert.doesNotMatch(SRC, /=\s*90;/);
});

test('TC-26 · computeTC2 rejects null trend early', () => {
  assert.match(SRC, /if\s*\(!trend\)\s*return\s*false/);
});
