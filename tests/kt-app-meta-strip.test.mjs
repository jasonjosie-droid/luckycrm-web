// kt-app-meta-strip (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(__dirname, '..', 'src', 'components', 'master-data-detail', 'MetaStrip.tsx'), 'utf8');

test('meta · emits .${variant}-meta root + items map', () => {
  assert.ok(src.includes('`${variant}-meta`'));
  assert.match(src, /items\.map/);
});

test('meta · 3 sub-atoms per item: meta-item + meta-label + meta-value', () => {
  assert.ok(src.includes('`${variant}-meta-item`'));
  assert.ok(src.includes('`${variant}-meta-label`'));
  assert.ok(src.includes('`${variant}-meta-value`'));
});

test('meta · mono item renders JetBrains Mono style inline', () => {
  assert.match(src, /item\.mono/);
  assert.match(src, /JetBrains Mono/);
});

test('meta · variant prop required', () => {
  assert.match(src, /variant:\s*Variant/);
});
