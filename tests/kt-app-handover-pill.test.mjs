// kt-app-handover-pill (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(__dirname, '..', 'src', 'components', 'master-data-detail', 'HandoverPill.tsx'), 'utf8');

test('handover · client-only', () => {
  assert.match(src, /^'use client';/m);
});

test('handover · emits .${variant}-handover-pill root', () => {
  assert.ok(src.includes('`${variant}-handover-pill`'));
});

test('handover · owner mono sub-atom + name + role', () => {
  assert.ok(src.includes('`${variant}-owner-mono`'));
  assert.match(src, /<strong>\{currentOwner\.name\}<\/strong>/);
  assert.match(src, /currentOwner\.role/);
});

test('handover · initials derived from name split (first 2 word first letters)', () => {
  assert.match(src, /currentOwner\.name[\s\S]*?\.split/);
  assert.match(src, /\.slice\(0, 2\)/);
});

test('handover · canManage gates the button', () => {
  assert.match(src, /canManage\s*\?/);
});

test('handover · MSIcon swap_horiz + "Bàn giao" label', () => {
  assert.match(src, /name="swap_horiz"/);
  assert.match(src, /Bàn giao/);
});

test('handover · onOpenPicker callback wired to button onClick', () => {
  assert.match(src, /onClick=\{onOpenPicker\}/);
});
