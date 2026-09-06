// K-ADS-SCANNER-HF-β · CP-3 · D366 font revert.
//
// HF-α CP-2 + Ⓜ4a expanded font-mono to cell dates for column-family coherence,
// but on Windows Jason saw an unfamiliar substitute (Geist Mono not loading
// consistently) and 12px baseline as "quá nhỏ". D366 partial-supersedes Ⓜ4a:
//   - Cell baseline 12 → 14px via styles.ts tableStyle.fontSize
//   - Dates + numeric columns get `tabular-nums` (Geist Sans with equal-width
//     digits) instead of `font-mono` for column alignment
//   - Domain + text cells drop `font-mono` entirely
//   - Long alphanumeric IDs (advertiserId 22-char · creativeId · session-id
//     hash) KEEP `font-mono` per D366 GUARD: "long alphanumeric ID cell
//     without tabular-nums OR font-mono ⇒ WARN"
//   - Non-cell mono sites (textarea input · log console · picker metadata)
//     stay mono — those are neither data cells nor readability regressions
//
// Grep-based per Ⓜ3 · Node-mjs source-truth.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CELL_FILES = {
  AdsFlatView: 'src/app/(dash)/ads-scanner/_components/AdsFlatView.tsx',
  AdvertisersAccordionView: 'src/app/(dash)/ads-scanner/_components/AdvertisersAccordionView.tsx',
  DomainsAggView: 'src/app/(dash)/ads-scanner/_components/DomainsAggView.tsx',
  SessionsView: 'src/app/(dash)/ads-scanner/_components/SessionsView.tsx',
  primitives: 'src/app/(dash)/ads-scanner/_components/primitives.tsx',
};
const NON_CELL_MONO_FILES = {
  ScanForm: 'src/app/(dash)/ads-scanner/_components/ScanForm.tsx',
  ExtractAllModal: 'src/app/(dash)/ads-scanner/_components/ExtractAllModal.tsx',
  OfferPicker: 'src/app/(dash)/ads-scanner/_components/OfferPicker.tsx',
  SpyHubPicker: 'src/app/(dash)/ads-scanner/_components/SpyHubPicker.tsx',
};
const STYLES = 'src/app/(dash)/ads-scanner/_components/styles.ts';

const cellSrc = Object.fromEntries(
  Object.entries(CELL_FILES).map(([k, p]) => [k, readFileSync(join(ROOT, p), 'utf8')]),
);
const nonCellSrc = Object.fromEntries(
  Object.entries(NON_CELL_MONO_FILES).map(([k, p]) => [k, readFileSync(join(ROOT, p), 'utf8')]),
);
const stylesSrc = readFileSync(join(ROOT, STYLES), 'utf8');

function countMatches(src, re) {
  return (src.match(re) || []).length;
}

test('D366 · styles.ts baseline bumped 12 → 14 (tableStyle + th)', () => {
  assert.match(
    stylesSrc,
    /export const tableStyle:\s*CSSProperties\s*=\s*\{[\s\S]*?fontSize:\s*14/,
    'tableStyle.fontSize = 14',
  );
  assert.match(
    stylesSrc,
    /export const th:\s*CSSProperties\s*=\s*\{[\s\S]*?fontSize:\s*14/,
    'th.fontSize = 14 (matches tableStyle baseline)',
  );
  assert.doesNotMatch(
    stylesSrc,
    /export const tableStyle:\s*CSSProperties\s*=\s*\{[\s\S]*?fontSize:\s*12/,
    'no stale tableStyle.fontSize = 12',
  );
});

test('D366 · cell font-mono narrowed to 3 selective sites (long alphanumeric IDs only)', () => {
  // Per D366 GUARD: dates + text cells drop mono; long IDs may keep it.
  // The 3 permitted sites are advertiserId (AdvertisersAccordionView),
  // session-id hash (SessionsView), and creativeId (primitives CreativeIdCell).
  //
  // Grep className-attribute usage only — inline comments that mention the
  // token literally must not inflate the count (source-truth per D264 strip-
  // comments-before-source-match).
  const classNameMono = /className="[^"]*\bfont-mono\b/g;
  const perFile = Object.fromEntries(
    Object.entries(cellSrc).map(([k, s]) => [k, countMatches(s, classNameMono)]),
  );
  const total = Object.values(perFile).reduce((a, b) => a + b, 0);
  assert.equal(
    total,
    3,
    `expected 3 selective font-mono className usages in cell files, saw ${total}: ${JSON.stringify(perFile)}`,
  );
  assert.equal(perFile.AdsFlatView, 0, 'AdsFlatView cells fully drop font-mono');
  assert.equal(perFile.DomainsAggView, 0, 'DomainsAggView cells fully drop font-mono');
  assert.equal(perFile.AdvertisersAccordionView, 1, 'AdvertisersAccordionView keeps mono only on advertiserId');
  assert.equal(perFile.SessionsView, 1, 'SessionsView keeps mono only on session id hash');
  assert.equal(perFile.primitives, 1, 'primitives keeps mono only on CreativeIdCell');
});

test('D366 · numeric column cells (dates + counts + duration) render with tabular-nums', () => {
  // Every cell file must have at least one tabular-nums use once its date/count
  // columns are switched off font-mono.
  const perFile = Object.fromEntries(
    Object.entries(cellSrc).map(([k, s]) => [k, countMatches(s, /\btabular-nums\b/g)]),
  );
  assert.ok(perFile.AdsFlatView >= 2, `AdsFlatView tabular-nums on 2 dates (firstShown+lastShown); saw ${perFile.AdsFlatView}`);
  assert.ok(perFile.AdvertisersAccordionView >= 3, `AdvertisersAccordionView tabular-nums on ≥3 date cells; saw ${perFile.AdvertisersAccordionView}`);
  assert.ok(perFile.DomainsAggView >= 2, `DomainsAggView tabular-nums on 2 dates; saw ${perFile.DomainsAggView}`);
  assert.ok(perFile.SessionsView >= 3, `SessionsView tabular-nums on numeric cells (counts + started + duration); saw ${perFile.SessionsView}`);
});

test('D366 · cell text-xs (12px) baseline eliminated (bumped to text-sm 14px)', () => {
  // Direct-cell text-xs was the source of Jason "quá nhỏ" complaint. Log
  // consoles / metadata badges in non-cell code may still use text-xs; that
  // is scoped separately (log console density, badge chrome).
  for (const [name, src] of Object.entries(cellSrc)) {
    // Match text-xs only when it appears on a <td/> data cell (not on badges
    // inside primitives.tsx that render inside cells). Grep on className
    // strings that also contain any <td … className= pattern.
    const cellTextXs = src.match(/<td[^>]*className="[^"]*\btext-xs\b/g) || [];
    assert.equal(cellTextXs.length, 0, `${name} still has <td className="…text-xs…"> — ${cellTextXs.length} sites`);
  }
});

test('D366 · non-cell font-mono sites preserved (textarea · log console · picker metadata)', () => {
  // These are appropriate uses of mono (input · pseudo-terminal · fixed-width
  // metadata badges) and are NOT what D366 targets. Guard against accidental
  // sweep that would over-correct.
  assert.match(nonCellSrc.ScanForm, /\bfont-mono\b/, 'ScanForm textarea keeps font-mono (input, not cell)');
  assert.match(nonCellSrc.ExtractAllModal, /\bfont-mono\b/, 'ExtractAllModal log console keeps font-mono (pseudo-terminal)');
  assert.match(nonCellSrc.OfferPicker, /\bfont-mono\b/, 'OfferPicker metadata badge keeps font-mono (picker chrome)');
  assert.match(nonCellSrc.SpyHubPicker, /\bfont-mono\b/, 'SpyHubPicker metadata badge keeps font-mono (picker chrome)');
});
