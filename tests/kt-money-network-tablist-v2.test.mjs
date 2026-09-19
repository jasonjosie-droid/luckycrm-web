// kt-money-network-tablist-v2 (K-MONEY-GRAIN · kỳ 4 · ε · 2026-09-20)
// HF-Bug2 · NetworkTablist v2 responsive redesign · sibling dropdown fallback.
//
// v2 preserves the α mint flat `.aac-tablist` button strip (baseline-shift-zero)
// and adds a sibling `.aac-tablist-dropdown` native <select> for mobile <480px.
// The scroll-snap + dropdown-visibility rules live in affiliate-accounts-v3.css
// appended EOF (keeps §TABLIST BY NETWORK line numbers of the α block stable).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const componentPath = join(
  __dirname,
  '..',
  'src',
  'components',
  'master-data-detail',
  'NetworkTablist.tsx',
);
const cssPath = join(
  __dirname,
  '..',
  'src',
  'app',
  '(dash)',
  'affiliate-accounts',
  'affiliate-accounts-v3.css',
);
const src = readFileSync(componentPath, 'utf8');
const css = readFileSync(cssPath, 'utf8');

test('v2 · component preserves "use client" boundary directive', () => {
  assert.match(src, /^'use client';/m);
});

test('v2 · component preserves prop signature {networks, activeKey, onSelect, children}', () => {
  assert.match(src, /networks:\s*NetworkTab\[\]/);
  assert.match(src, /activeKey:\s*string/);
  assert.match(src, /onSelect:\s*\(key:\s*string\)\s*=>\s*void/);
  assert.match(src, /children:\s*React\.ReactNode/);
});

test('v2 · .aac-tablist wrapper preserves role="tablist" + aria-label (α parity)', () => {
  assert.match(
    src,
    /className="aac-tablist"\s+role="tablist"\s+aria-label="Affiliate networks"/,
  );
});

test('v2 · dropdown sibling .aac-tablist-dropdown wraps .aac-tablist-select native <select>', () => {
  assert.match(src, /className="aac-tablist-dropdown"/);
  assert.match(src, /<select\s+className="aac-tablist-select"/);
  assert.match(src, /onChange=\{\(e\)\s*=>\s*onSelect\(e\.target\.value\)\}/);
});

test('v2 · dropdown <option> emitted per network with displayName + count', () => {
  assert.match(src, /<option key=\{net\.key\} value=\{net\.key\}>/);
  assert.match(src, /\{net\.displayName\}\s*\(\{net\.count\}\)/);
});

test('v2 · tab strip preserves per-tab role="tab" + aria-selected + data-active', () => {
  assert.match(src, /role="tab"/);
  assert.match(src, /aria-selected=\{net\.key === activeKey\}/);
  assert.match(src, /data-active=\{net\.key === activeKey \? ['"]true['"] : undefined\}/);
});

test('v2 · .aac-tab-icon[data-net=hueSlug] chip contract preserved', () => {
  assert.match(src, /className="aac-tab-icon"/);
  assert.match(src, /data-net=\{net\.hueSlug\}/);
});

test('v2 · tab-body renderer with role="tabpanel" unchanged', () => {
  assert.match(src, /className="aac-tab-body" role="tabpanel"/);
});

test('v2 CSS · scroll-snap-type x mandatory declared inside @media (min-width: 480px)', () => {
  assert.match(
    css,
    /@media\s*\(min-width:\s*480px\)\s*\{[\s\S]*?\.aac-tablist\s*\{[\s\S]*?scroll-snap-type:\s*x\s+mandatory/,
  );
});

test('v2 CSS · .aac-tablist .aac-tab child scroll-snap-align start (≥480 scope)', () => {
  assert.match(
    css,
    /@media\s*\(min-width:\s*480px\)\s*\{[\s\S]*?\.aac-tablist\s+\.aac-tab\s*\{[\s\S]*?scroll-snap-align:\s*start/,
  );
});

test('v2 CSS · .aac-tablist-dropdown display:none default (≥480 tablist wins)', () => {
  assert.match(css, /\.aac-tablist-dropdown\s*\{[\s\S]*?display:\s*none/);
});

test('v2 CSS · .aac-tablist-select declares width 100% + token font-size', () => {
  assert.match(css, /\.aac-tablist-select\s*\{[\s\S]*?width:\s*100%/);
  assert.match(css, /\.aac-tablist-select\s*\{[\s\S]*?font-size:\s*var\(--aac-fs-13\)/);
});

test('v2 CSS · @media (max-width: 479px) swaps to dropdown-only path', () => {
  assert.match(
    css,
    /@media\s*\(max-width:\s*479px\)\s*\{[\s\S]*?\.aac-tablist\s*\{\s*display:\s*none/,
  );
  assert.match(
    css,
    /@media\s*\(max-width:\s*479px\)\s*\{[\s\S]*?\.aac-tablist-dropdown\s*\{\s*display:\s*block/,
  );
});

test('v2 CSS · hue chip contract preserved (7 network data-net rules · α parity)', () => {
  for (const net of ['impact', 'cj', 'shareasale', 'everbee', 'uppromote', 'rewardful', 'goaffpro']) {
    assert.match(
      css,
      new RegExp(`\\.aac-tab-icon\\[data-net="${net}"\\]\\s*\\{\\s*background:\\s*var\\(--aac-net-${net}\\)`),
    );
  }
});
