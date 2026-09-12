// K-TRAFFIC-V2-HF-γ-03 · Label rename + tooltip (columns.ts + panel.client Card 2).
// Assertion target ≥ 8.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const COLUMNS = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'columns.ts'), 'utf8');
const CLIENT = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'panel.client.tsx'), 'utf8');

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}
const COLUMNS_NC = stripComments(COLUMNS);
const CLIENT_NC = stripComments(CLIENT);

test('γ-03-01 · EnrichmentColumn.tooltip field added (optional)', () => {
  assert.match(COLUMNS_NC, /tooltip\?:\s*string/);
});

test('γ-03-02 · advertiser column label = "NQC" (no "(45d)" suffix)', () => {
  assert.match(COLUMNS_NC, /key:\s*['"]advertiser['"][\s\S]{0,120}?label:\s*['"]NQC['"]/);
});

test('γ-03-03 · advertiser column tooltip = "data 45 ngày gần nhất"', () => {
  assert.match(COLUMNS_NC, /key:\s*['"]advertiser['"][\s\S]{0,200}?tooltip:\s*['"]data 45 ngày gần nhất['"]/);
});

test('γ-03-04 · creative column label = "CAMPs" (renamed from "Creative (45d)")', () => {
  assert.match(COLUMNS_NC, /key:\s*['"]creative['"][\s\S]{0,120}?label:\s*['"]CAMPs['"]/);
});

test('γ-03-05 · creative column tooltip = "chiến dịch quảng cáo 45 ngày gần nhất"', () => {
  assert.match(COLUMNS_NC, /key:\s*['"]creative['"][\s\S]{0,200}?tooltip:\s*['"]chiến dịch quảng cáo 45 ngày gần nhất['"]/);
});

test('γ-03-06 · old labels "NQC (45d)" and "Creative (45d)" REMOVED from columns.ts', () => {
  assert.doesNotMatch(COLUMNS_NC, /['"]NQC \(45d\)['"]/);
  assert.doesNotMatch(COLUMNS_NC, /['"]Creative \(45d\)['"]/);
});

test('γ-03-07 · panel.client <th> renders <abbr title={c.tooltip}> for columns with tooltip', () => {
  assert.match(CLIENT_NC, /<abbr\s+title=\{c\.tooltip\}/);
});

test('γ-03-08 · compact-mode Card 2 uses NQC + CAMPs labels (renamed from "NQC (45 ngày)" / "Quảng cáo (45 ngày)")', () => {
  assert.match(CLIENT_NC, /<abbr\s+title=\{NQC_TOOLTIP\}[^>]*>NQC<\/abbr>/);
  assert.match(CLIENT_NC, /<abbr\s+title=\{CAMPS_TOOLTIP\}[^>]*>CAMPs<\/abbr>/);
});

test('γ-03-09 · compact-mode old labels "NQC (45 ngày)" and "Quảng cáo (45 ngày)" REMOVED', () => {
  assert.doesNotMatch(CLIENT_NC, /NQC \(45 ngày\)/);
  assert.doesNotMatch(CLIENT_NC, /Quảng cáo \(45 ngày\)/);
});

test('γ-03-10 · tooltip constants defined in panel.client (NQC_TOOLTIP + CAMPS_TOOLTIP)', () => {
  assert.match(CLIENT_NC, /NQC_TOOLTIP\s*=\s*['"]data 45 ngày gần nhất['"]/);
  assert.match(CLIENT_NC, /CAMPS_TOOLTIP\s*=\s*['"]chiến dịch quảng cáo 45 ngày gần nhất['"]/);
});
