// kt-app-kpi-strip (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)
// Discriminated union: variant='app'|'aod' → grid tiles · variant='aac' → hero inline strip.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(__dirname, '..', 'src', 'components', 'master-data-detail', 'KpiStrip.tsx'), 'utf8');

test('kpi · β grid emits .${variant}-kpi-grid wrapper + tiles', () => {
  assert.ok(src.includes('`${variant}-kpi-grid`'));
  assert.ok(src.includes('`${variant}-kpi-tile`'));
});

test('kpi · β tile carries [data-hue=participations|accounts|reflinks|commission]', () => {
  assert.match(src, /data-hue=\{item\.hue\}/);
});

test('kpi · β tile sub-atoms: kpi-icon-row + kpi-value + kpi-sub', () => {
  assert.ok(src.includes('`${variant}-kpi-icon-row`'));
  assert.ok(src.includes('`${variant}-kpi-value`'));
  assert.ok(src.includes('`${variant}-kpi-sub`'));
});

test('kpi · γ shape emits .aac-hero-kpi-strip wrapper + .aac-hero-kpi', () => {
  assert.match(src, /className="aac-hero-kpi-strip"/);
  assert.match(src, /className="aac-hero-kpi"/);
});

test('kpi · γ sub-atoms: hero-kpi-label + hero-kpi-value + tf-unit (optional)', () => {
  assert.match(src, /className="aac-hero-kpi-label"/);
  assert.match(src, /className="aac-hero-kpi-value"/);
  assert.match(src, /className="aac-tf-unit"/);
});

test('kpi · γ value has [data-accent] when item.accent=true', () => {
  assert.match(src, /data-accent=\{item\.accent \? ['"]true['"] : undefined\}/);
});

test('kpi · discriminated union prop type (variant excludes items shape)', () => {
  assert.match(src, /\|\s*\{\s*variant:\s*['"]app['"] \| ['"]aod['"];\s*items:\s*KpiItem/);
  assert.match(src, /\|\s*\{\s*variant:\s*['"]aac['"];\s*items:\s*HeroKpiItem/);
});
