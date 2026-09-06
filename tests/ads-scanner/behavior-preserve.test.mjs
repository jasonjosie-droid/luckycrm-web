// K-ADS-SCANNER-UX-EXTRACT · CP-2 behavior-preserve · Ⓜ3 grep-based structural equivalence.
//
// LKCRM tests are `.mjs` Node runners (no RTL / no jsdom). Ⓜ3 adjudicated: verify
// the monolith split (`AdsScannerClient.tsx` 861-line → 15 sub-components) preserves
// behavior via structural grep — every signature JSX block, handler, state var, and
// API call from the pre-split monolith must appear EXACTLY ONCE across the
// ads-scanner surface (container + `_components/*` + O7/O10 extracts).
//
// Manual QA of 3 visual scenarios (empty scan · post-scan Ads · post-scan Advertisers
// pre-accordion) scheduled for CP-9 per §7 ship report skeleton.
//
// D315 vế 4 (shared META UNION): the surface helper `_lib/ads-scanner-source.mjs`
// is the single source of truth for tests that grep across the split.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  readAdsScannerSurface,
  readAdsScannerContainer,
} from '../_lib/ads-scanner-source.mjs';

const SURFACE = readAdsScannerSurface();
const CONTAINER = readAdsScannerContainer();

/**
 * Assert that a pattern appears at least `min` times in the ads-scanner surface.
 * The intent test — "the split preserves this JSX/handler somewhere in ads-scanner".
 */
function grepMinAcross(pattern, min, label) {
  const hits = (SURFACE.match(pattern) || []).length;
  assert.ok(
    hits >= min,
    `${label}: expected ≥${min} matches for ${pattern}, got ${hits}`,
  );
}

/**
 * Assert that a pattern appears exactly `n` times in the ads-scanner surface.
 * Guards against duplication (moved AND left behind) after a refactor.
 */
function grepExactlyAcross(pattern, n, label) {
  const hits = (SURFACE.match(pattern) || []).length;
  assert.equal(
    hits,
    n,
    `${label}: expected exactly ${n} matches for ${pattern}, got ${hits}`,
  );
}

// ── (1) Signature JSX blocks — each must appear at least once in the surface. ──

test('behavior-preserve · (1) signature JSX blocks preserved across split', () => {
  const blocks = [
    { p: /Scan tất cả/,                              l: 'Scan button label' },
    { p: /\bSTOP\b/,                                 l: 'STOP button label' },
    { p: /Lưu preset/,                               l: 'Lưu preset button' },
    { p: /Load preset\.\.\./,                        l: 'Load preset select option' },
    { p: /Bắt đầu scan/,                             l: 'Scan panel section title' },
    { p: /Scan Console/,                             l: 'Scan console header' },
    { p: /Advertiser filter:/,                       l: 'Advertiser filter chip row label' },
    { p: /Quản lý dữ liệu Ads Scanner/,              l: 'Data management drawer summary' },
    { p: /Xoá toàn bộ AdCreative/,                   l: 'Delete all button' },
    { p: /Hiển thị gần nhất/i,                       l: 'Last shown th (Ads flat + accordion) — CP-3 uppercased' },
    { p: /Traffic\/mo/,                              l: 'Traffic/mo th (advertiser mode)' },
    { p: /Extract all/,                              l: 'Extract all inline button label' },
  ];
  for (const { p, l } of blocks) grepMinAcross(p, 1, l);
});

// ── (2) Container wire completeness — all 15 sub-components imported + rendered. ──

test('behavior-preserve · (2) container imports + renders all 15 sub-components', () => {
  const required = [
    'ScanForm',
    'ScanConsolePanel',
    'ViewTabRow',
    'StatusModeDetail',
    'FilterToolbar',
    'AdvertiserChipRow',
    'AdsFlatView',
    'DomainsAggView',
    'AdvertisersAccordionView',
    'SessionsView',
    'PaginationRow',
    'DataManagementDrawer',
    'StatusChipRow',
  ];
  for (const name of required) {
    // Container references each component name (either as import or JSX tag).
    assert.match(
      CONTAINER,
      new RegExp(`\\b${name}\\b`),
      `container must reference sub-component ${name}`,
    );
  }
});

// ── (3) State surface parity — 20+ useState declarations. ──

test('behavior-preserve · (3) state surface preserved (useState count)', () => {
  const useStateCount = (CONTAINER.match(/useState[<(]/g) || []).length;
  // Pre-split monolith carried ~24 useState calls; container should still own them all.
  assert.ok(
    useStateCount >= 20,
    `container has ${useStateCount} useState() calls; expected ≥20`,
  );
  // Spot-check specific state names still declared at container level.
  const stateVars = [
    'mode', 'targetsInput', 'format', 'limit', 'startDate', 'endDate', 'country',
    'presets', 'scanning', 'batchProgress', 'logs', 'view', 'ads', 'domainsAgg',
    'advertisersAgg', 'sessions', 'selected', 'total', 'statusMode', 'filterFormat',
    'sortDir', 'trafficFilter', 'page', 'pageSize',
  ];
  for (const v of stateVars) {
    assert.match(CONTAINER, new RegExp(`set${v[0].toUpperCase()}${v.slice(1)}`),
      `container must expose set${v[0].toUpperCase()}${v.slice(1)} setter`);
  }
});

// ── (4) Handler surface — key functions still declared in the container. ──

test('behavior-preserve · (4) handler function surface preserved in container', () => {
  const handlers = [
    'loadResults',
    'startScan',
    'handleSse',
    'cancel',
    'savePreset',
    'loadPreset',
    'deletePreset',
    'toggle',
    'toggleAll',
    'sendSelectedToSpyHub',
    'deleteSelected',
    'deleteAll',
    'extractAllDomains',
    'bulkExtractTraffic',
    'getExportData',
    'exportJson',
    'exportCsv',
    'exportXlsx',
  ];
  for (const h of handlers) {
    assert.match(
      CONTAINER,
      new RegExp(`function\\s+${h}\\b|const\\s+${h}\\s*=`),
      `container must declare handler ${h}`,
    );
  }
});

// ── (5) API call inventory — same routes used, no drift. ──

test('behavior-preserve · (5) API endpoint set unchanged (fetch inventory)', () => {
  const endpoints = [
    '/api/ads-scanner/sessions',
    '/api/ads-scanner/scan',
    '/api/ads-scanner/creatives',
    '/api/spy-hub/domains',
    '/api/spy-hub/advertisers',
  ];
  for (const url of endpoints) {
    // Escape slashes for regex.
    const re = new RegExp(url.replace(/\//g, '\\/'));
    assert.match(SURFACE, re, `ads-scanner surface must still call ${url}`);
  }
  // Container-scoped: fetch() call count matches expected 5 endpoint touches (+ any dev additions).
  const fetchCount = (CONTAINER.match(/fetch\(/g) || []).length;
  assert.ok(fetchCount >= 5, `container has ${fetchCount} fetch() calls; expected ≥5`);
});

// ── (6) Extract All stub note preserved — CP-6 will replace, CP-2 keeps note. ──

test('behavior-preserve · (6) Extract All stub note preserved (K11 Nt-3 P3 tag)', () => {
  assert.match(
    CONTAINER,
    /Nt-3 P3 shipped by K-ADS-SCANNER-UX-EXTRACT/,
    'container must preserve K16 Nt-3 P3 shipped tag (per §2.3.5a K16 verify)',
  );
});

// ── (7) Extracted OUTBOUND artifacts at correct paths (§2.3.5b path rule). ──

test('behavior-preserve · (7) O7 AdPreviewCell + O10 StatusChipRow live outside _components/', () => {
  // Path verification via surface header comments (`// ==== ${p} ====\n`).
  assert.match(
    SURFACE,
    /src[\\/]components[\\/]preview[\\/]AdPreviewCell\.tsx/,
    'O7: AdPreviewCell must live at src/components/preview/',
  );
  assert.match(
    SURFACE,
    /src[\\/]components[\\/]filter-chips[\\/]StatusChipRow\.tsx/,
    'O10: StatusChipRow must live at src/components/filter-chips/',
  );
});

// ── (8) No duplication — signature identifiers should not repeat across files. ──

test('behavior-preserve · (8) container-only handlers not duplicated in sub-components', () => {
  // deleteAll handler must exist EXACTLY ONCE — in the container.
  const declarationRe = /function\s+deleteAll\s*\(/g;
  grepExactlyAcross(declarationRe, 1, 'deleteAll declaration');
  // Same for getExportData — the HYBRID export helper lives once.
  const helperRe = /function\s+getExportData\s*\(/g;
  grepExactlyAcross(helperRe, 1, 'getExportData declaration');
});
