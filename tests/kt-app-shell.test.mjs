// kt-app-shell (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)
// Source-truth guard for MasterDataDetailShell (canvas1 §4 emission boundary).

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FILE = join(__dirname, '..', 'src', 'components', 'master-data-detail', 'MasterDataDetailShell.tsx');
const INDEX = join(__dirname, '..', 'src', 'components', 'master-data-detail', 'index.ts');

test('shell · file exists', () => assert.equal(existsSync(FILE), true));

test('shell · barrel re-exports MasterDataDetailShell', () => {
  const src = readFileSync(INDEX, 'utf8');
  assert.match(src, /export\s*\{\s*MasterDataDetailShell\s*\}/);
});

const src = readFileSync(FILE, 'utf8');

test('shell · variant prop required (no default)', () => {
  assert.match(src, /variant:\s*Variant/);
});

test('shell · emits .${variant}-shell root class', () => {
  assert.match(src, /`\$\{variant\}-shell`/);
});

test('shell · tabs wrapper carries role="tablist" (a11y anchor)', () => {
  assert.match(src, /role="tablist"/);
});

test('shell · tab-body wrapper carries role="tabpanel"', () => {
  assert.match(src, /role="tabpanel"/);
});

test('shell · TabConfig data-driven (Array.map over tabs)', () => {
  assert.match(src, /tabs\.map\(/);
});

test('shell · currencyToggle slot renders before breadcrumb (Q-84-06 detail-only)', () => {
  const currencyIdx = src.indexOf('{currencyToggle}');
  const breadcrumbIdx = src.indexOf('{breadcrumb ?');
  assert.ok(currencyIdx > 0 && breadcrumbIdx > 0 && currencyIdx < breadcrumbIdx);
});

test('shell · sidebar renders as <aside> for a11y', () => {
  assert.match(src, /<aside className=\{`\$\{variant\}-sidebar`\}>/);
});

test('shell · tab uses <Link href={tab.href}> for deep-link (not <button>)', () => {
  assert.match(src, /import Link from ['"]next\/link['"]/);
  assert.match(src, /<Link[\s\S]*?href=\{tab\.href\}/);
});

test('shell · active tab attribute data-active="true"', () => {
  assert.match(src, /data-active=\{active \? ['"]true['"] : undefined\}/);
});
