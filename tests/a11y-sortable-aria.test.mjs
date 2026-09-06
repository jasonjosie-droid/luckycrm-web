// K5b-A11Y-MOBILE V8 · a11y grep-based invariant test (2026-08-30).
//
// SOURCE: EXECUTOR_PROMPTS.md §K5b-A11Y-MOBILE §PLAN V8 · D294 (5 nguyên tắc
// interaction) · D298 (mobile bảng→card breakpoint · GUARD hardened via test).
//
// Anchors 4 assertion groups:
//   (a) V10 CSS foundation — `.lp-mobile-card-list` + `.lp-mobile-card` selectors
//       exist in globals.css. GUARD: removing the class block breaks D298 mobile
//       card contract for all 9 Tier 1 consumers.
//   (b) V11-a aria-sort — spy-hub SpyHubClient.tsx and ads-scanner AdsScannerClient.tsx
//       (previously bare <th onClick> unicode arrow · WAI-ARIA fail) now emit
//       aria-sort attribute on their sortable headers. GUARD: 6 (spy-hub) + 1
//       (ads-scanner) sortable columns minimum.
//   (c) V11-b SortableTh focus-ring — src/components/table/SortableTh.tsx button
//       exposes focus-visible:ring-2 focus-visible:ring-focus (or equivalent
//       focus-visible: ring class family). GUARD: removing the ring hides
//       keyboard focus indicator on all SortableTh consumers.
//   (d) V11-c motion-reduce — globals.css guards `.lp-mobile-card`,
//       `.gag-workspace-btn`, `.gag-drawer-item` transitions with
//       `@media (prefers-reduced-motion: reduce)`. GUARD: transitions on
//       hover/state changes trigger vestibular disorders when guard removed.
//
// Ⓜ MUTATIONS (D177/D281 · required per prompt · 4 minimum):
//   • Ⓜ1: revert `.lp-mobile-card-list { ... }` block from globals.css
//     ⇒ (a) `mobile-card-list-defined` RED · restore GREEN
//   • Ⓜ2: remove `aria-sort=` from spy-hub/SpyHubClient.tsx (or reduce below 6)
//     ⇒ (b) `spy-hub-aria-sort-min-6` RED · restore GREEN
//   • Ⓜ3: remove `focus-visible:ring-2 focus-visible:ring-focus` from
//     src/components/table/SortableTh.tsx button className
//     ⇒ (c) `sortable-th-focus-ring` RED · restore GREEN
//   • Ⓜ4: remove `@media (prefers-reduced-motion: reduce)` guard for
//     `.gag-workspace-btn` from globals.css
//     ⇒ (d) `gag-workspace-btn-motion-reduce` RED · restore GREEN
//
// Backup outside tsc scope (memory feedback_backup_outside_tsc_scope_and_pipe_exit_trap).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readAdsScannerSurface } from './_lib/ads-scanner-source.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const GLOBALS_CSS = join(ROOT, 'src', 'app', 'globals.css');
const SORTABLE_TH = join(ROOT, 'src', 'components', 'table', 'SortableTh.tsx');
const SPY_HUB = join(ROOT, 'src', 'app', '(dash)', 'spy-hub', 'SpyHubClient.tsx');

function read(path) {
  return readFileSync(path, 'utf8');
}

// (a) V10 CSS foundation
test('a11y·(a)·mobile-card-list-defined · globals.css declares .lp-mobile-card-list + .lp-mobile-card', () => {
  const css = read(GLOBALS_CSS);
  assert.match(css, /\.lp-mobile-card-list\s*\{/, '.lp-mobile-card-list selector missing');
  assert.match(css, /\.lp-mobile-card\s*\{/, '.lp-mobile-card selector missing');
  assert.match(css, /\.lp-mobile-card-row\s*\{/, '.lp-mobile-card-row selector missing');
  assert.match(css, /\.lp-mobile-card-label\s*\{/, '.lp-mobile-card-label selector missing');
  assert.match(css, /\.lp-mobile-card-value\s*\{/, '.lp-mobile-card-value selector missing');
});

// (b) V11-a aria-sort presence
test('a11y·(b)·spy-hub-aria-sort-min-6 · spy-hub emits aria-sort on ≥6 sortable columns', () => {
  const src = read(SPY_HUB);
  const hits = src.match(/aria-sort=/g) || [];
  assert.ok(
    hits.length >= 6,
    `expected ≥6 aria-sort attributes in spy-hub (2 tables × 3 sortable cols each), got ${hits.length}`
  );
});

test('a11y·(b)·ads-scanner-aria-sort-min-1 · ads-scanner surface emits aria-sort on ≥1 sortable column', () => {
  // K-ADS-SCANNER-UX-EXTRACT CP-2 · monolith split moved <th aria-sort> from
  // AdsScannerClient.tsx into _components/AdsFlatView.tsx. Grep the aggregated
  // ads-scanner surface (D315 vế 4 shared-META-UNION).
  const src = readAdsScannerSurface();
  const hits = src.match(/aria-sort=/g) || [];
  assert.ok(
    hits.length >= 1,
    `expected ≥1 aria-sort attribute across ads-scanner surface (Last shown sortable col), got ${hits.length}`
  );
});

// (c) V11-b SortableTh focus-ring
test('a11y·(c)·sortable-th-focus-ring · SortableTh button carries focus-visible ring', () => {
  const src = read(SORTABLE_TH);
  assert.match(
    src,
    /focus-visible:ring/,
    'SortableTh.tsx button className missing focus-visible:ring family (V11-b regression)'
  );
});

// (d) V11-c motion-reduce guards
test('a11y·(d)·lp-mobile-card-motion-reduce · globals.css guards .lp-mobile-card transitions', () => {
  const css = read(GLOBALS_CSS);
  // Match a prefers-reduced-motion @media block containing .lp-mobile-card selector.
  const pattern = /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)\s*\{[^}]*\.lp-mobile-card\b/;
  assert.match(css, pattern, '.lp-mobile-card transition not guarded by @media (prefers-reduced-motion: reduce)');
});

test('a11y·(d)·gag-workspace-btn-motion-reduce · globals.css guards .gag-workspace-btn transitions', () => {
  const css = read(GLOBALS_CSS);
  const pattern = /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)\s*\{[^}]*\.gag-workspace-btn\b/;
  assert.match(css, pattern, '.gag-workspace-btn transition not guarded by @media (prefers-reduced-motion: reduce)');
});

test('a11y·(d)·gag-drawer-item-motion-reduce · globals.css guards .gag-drawer-item transitions', () => {
  const css = read(GLOBALS_CSS);
  const pattern = /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)\s*\{[^}]*\.gag-drawer-item\b/;
  assert.match(css, pattern, '.gag-drawer-item transition not guarded by @media (prefers-reduced-motion: reduce)');
});
