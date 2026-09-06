// K-ADS-SCANNER-HF-α · CP-4 · A4 parent header align + A5 child 5-col + A6 advertiser mode drops CID/FORMAT.
//
// Combined into one file: three orthogonal but same-layer table-shape invariants,
// each cheap grep-based per Ⓜ3.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const ACCORDION = join(ROOT, 'src', 'components', 'accordion', 'AccordionListView.tsx');
const ADS_SCANNER_COMPONENTS = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components');
const ADVERTISERS_VIEW = join(ADS_SCANNER_COMPONENTS, 'AdvertisersAccordionView.tsx');
const ADS_FLAT_VIEW = join(ADS_SCANNER_COMPONENTS, 'AdsFlatView.tsx');

const accordion = readFileSync(ACCORDION, 'utf8');
const advertisers = readFileSync(ADVERTISERS_VIEW, 'utf8');
const adsFlat = readFileSync(ADS_FLAT_VIEW, 'utf8');

// ─── A4 · Parent header column alignment ─────────────────────────────────

test('A4 · AccordionListView exposes renderParentColgroup + renderChildHeader + childTableStyle props', () => {
  assert.match(accordion, /renderParentColgroup\?\s*:\s*\(\)\s*=>\s*ReactNode/, 'renderParentColgroup prop');
  assert.match(accordion, /renderChildHeader\?\s*:\s*\(\)\s*=>\s*ReactNode/, 'renderChildHeader prop');
  assert.match(accordion, /childTableStyle\?\s*:\s*CSSProperties/, 'childTableStyle prop');
});

test('A4 · AccordionListView parent table renders parentColgroup + uses table-layout: fixed', () => {
  // Parent table must call renderParentColgroup and pin table-layout: fixed for cross-table width alignment.
  assert.match(accordion, /\{renderParentColgroup\?\.\(\)\}/, 'parent colgroup slot rendered');
  assert.match(accordion, /borderCollapse:\s*'collapse',\s*fontSize:\s*13,\s*tableLayout:\s*'fixed'/, 'table-layout: fixed on parent');
});

test('A4 · AdvertisersAccordionView pins ParentColgroup on BOTH the header table and AccordionListView', () => {
  assert.match(advertisers, /function ParentColgroup\(\)/, 'ParentColgroup helper defined');
  // Header table wraps ParentColgroup directly.
  assert.match(advertisers, /tableLayout:\s*'fixed'[\s\S]{0,120}<ParentColgroup\s*\/>/, 'header table renders ParentColgroup');
  // Passed through to AccordionListView too.
  assert.match(advertisers, /renderParentColgroup=\{\(\)\s*=>\s*<ParentColgroup\s*\/>\}/, 'AccordionListView receives ParentColgroup');
});

// ─── A5 · Child rewrite to 5 cols ─────────────────────────────────────────

test('A5 · Child header supplied via renderChildHeader — exactly 5 <th>', () => {
  const childHeaderMatch = advertisers.match(/function ChildHeader\(\)[\s\S]+?^\}/m);
  assert.ok(childHeaderMatch, 'ChildHeader helper must exist');
  const body = childHeaderMatch[0];
  const thCount = (body.match(/<th\b/g) || []).length;
  assert.equal(thCount, 5, `expected 5 <th> in ChildHeader, got ${thCount}`);
  // Order + labels per spec.
  assert.match(body, />PREVIEW</, 'PREVIEW label');
  assert.match(body, />HIỂN THỊ LẦN ĐẦU</, 'HIỂN THỊ LẦN ĐẦU label');
  assert.match(body, />HIỂN THỊ GẦN NHẤT</, 'HIỂN THỊ GẦN NHẤT label');
  assert.match(body, />ACTIVE DAY</, 'ACTIVE DAY label');
  // Last <th> is empty (Mở column reserved for button).
  assert.match(body, /aria-label="Mở"/, 'last <th> is aria-label="Mở"');
});

test('A5 · Child row body — exactly 5 <td> cells; drops checkbox + AD NAME + CreativeIdCell', () => {
  // Non-greedy match balked on `)` inside call sites; anchor the capture to the
  // </tr> that closes the arrow so nested parens don't confuse the boundary.
  const renderChildMatch = advertisers.match(/renderChildRow=\{\(ad\)\s*=>\s*\(([\s\S]+?<\/tr>)\s*\)\s*\}/);
  assert.ok(renderChildMatch, 'renderChildRow arrow must exist');
  const body = renderChildMatch[1];
  const tdCount = (body.match(/<td\b/g) || []).length;
  assert.equal(tdCount, 5, `expected 5 <td> in child row, got ${tdCount}`);
  // Anchors: PreviewCell first, dates via fmtDateDDMMYYYY, daysRunning present, OpenCreativeBtn last.
  assert.match(body, /<PreviewCell\b/, 'PreviewCell present');
  assert.match(body, /fmtDateDDMMYYYY\(ad\.firstShown\)/, 'firstShown date');
  assert.match(body, /fmtDateDDMMYYYY\(ad\.lastShown\)/, 'lastShown date');
  assert.match(body, /ad\.daysRunning\s*\?\?\s*'—'/, 'ACTIVE DAY reads ad.daysRunning direct (no compute per Q2)');
  assert.match(body, /<OpenCreativeBtn\b/, 'OpenCreativeBtn present');
  // Dropped: input type checkbox, advertiserName td, CreativeIdCell.
  assert.doesNotMatch(body, /type="checkbox"/, 'child checkbox column dropped');
  // Match only the pattern where advertiserName is rendered as visible cell text
  // (`>{ad.advertiserName …}<`), not the legit `advertiser={ad.advertiserName}`
  // pass-through prop into PreviewCell (used for alt/title text).
  assert.doesNotMatch(body, />\{ad\.advertiserName\b/, 'AD NAME cell dropped (parent row already shows it)');
  assert.doesNotMatch(body, /CreativeIdCell/, 'CreativeIdCell dropped from child (out of 5-col spec)');
});

test('A5 · CreativeIdCell import dropped from AdvertisersAccordionView (dead after removal)', () => {
  // Explicit import cleanup — half-finished import statements are a smell.
  assert.doesNotMatch(advertisers, /import\s*\{[^}]*CreativeIdCell[^}]*\}\s*from\s*'\.\/primitives'/, 'CreativeIdCell no longer imported');
});

test('A5 · Child table drops the gray/sunken background default (Jason "tô màu xám khó nhìn")', () => {
  // AccordionListView default no longer hard-codes surface-sunken bg.
  const childTableDeclaration = accordion.match(/<table[^>]*fontSize:\s*12[\s\S]{0,200}?>/);
  assert.ok(childTableDeclaration, 'child table declaration must exist');
  assert.doesNotMatch(childTableDeclaration[0], /background:\s*'var\(--surface-sunken\)'/, 'sunken background must be gone from default');
});

// ─── A6 · Advertiser mode drops CREATIVE ID + FORMAT ─────────────────────

test('A6 · CREATIVE ID + FORMAT header <th> gated by !isAdvertiser', () => {
  assert.match(adsFlat, /\{!isAdvertiser && <th[^>]*>CREATIVE ID<\/th>\}/, 'CREATIVE ID th gated');
  assert.match(adsFlat, /\{!isAdvertiser && <th[^>]*>FORMAT<\/th>\}/, 'FORMAT th gated');
});

test('A6 · CreativeIdCell + FormatBadge row cells gated by !isAdvertiser', () => {
  assert.match(adsFlat, /\{!isAdvertiser && <td[^>]*><CreativeIdCell\b/, 'CreativeIdCell td gated');
  assert.match(adsFlat, /\{!isAdvertiser && <td[^>]*><FormatBadge\b/, 'FormatBadge td gated');
});

test('A6 · export + DB persistence untouched — AdCreative type still carries creativeId + format', () => {
  // Sanity: types.ts still declares the fields; A6 only affects rendering.
  const types = readFileSync(join(ADS_SCANNER_COMPONENTS, 'types.ts'), 'utf8');
  assert.match(types, /creativeId\?:\s*string\s*\|\s*null/, 'creativeId still on AdCreative type');
  assert.match(types, /format:\s*string/, 'format still on AdCreative type');
});
