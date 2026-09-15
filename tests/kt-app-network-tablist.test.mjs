// kt-app-network-tablist (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)
// γ D441 core · variant='aac' hardcoded (γ-primary consumer)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(__dirname, '..', 'src', 'components', 'master-data-detail', 'NetworkTablist.tsx'), 'utf8');

test('network-tablist · client-only ("use client" directive)', () => {
  assert.match(src, /^'use client';/m);
});

test('network-tablist · emits .aac-tablist wrapper with role="tablist"', () => {
  assert.match(src, /className="aac-tablist"/);
  assert.match(src, /role="tablist"/);
});

test('network-tablist · aria-label present for a11y', () => {
  assert.match(src, /aria-label="Affiliate networks"/);
});

test('network-tablist · each button has role="tab" + aria-selected + data-active', () => {
  assert.match(src, /role="tab"/);
  assert.match(src, /aria-selected=\{net\.key === activeKey\}/);
  assert.match(src, /data-active=\{net\.key === activeKey \? ['"]true['"] : undefined\}/);
});

test('network-tablist · .aac-tab-icon carries [data-net=<hueSlug>] color chip', () => {
  assert.match(src, /className="aac-tab-icon"/);
  assert.match(src, /data-net=\{net\.hueSlug\}/);
});

test('network-tablist · tab-badge renders count', () => {
  assert.match(src, /className="aac-tab-badge">\{net\.count\}/);
});

test('network-tablist · tab-body wrapper with role="tabpanel" carries children', () => {
  assert.match(src, /className="aac-tab-body" role="tabpanel"/);
  assert.match(src, /\{children\}/);
});

test('network-tablist · onSelect callback invoked with key on click', () => {
  assert.match(src, /onClick=\{\(\)\s*=>\s*onSelect\(net\.key\)\}/);
});
