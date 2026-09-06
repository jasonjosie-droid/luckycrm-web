// K-ADS-SCANNER-HF-β · CP-5 · β5 + β6 + β7 + β8 · Advertiser-mode header polish.
//
// β5 · drop `title` tooltip from Extract-all button + ⚡ quick-filter button
//      (button label + icon already carry the meaning · redundant tooltip).
//      Select's `title` kept — that control is icon-less and the tooltip
//      labels the numeric-range picker.
// β6 · stack DOMAIN column header + Extract-all button vertically so the
//      row-header reads cleanly on narrow widths.
// β7 · rename `TRAFFIC/MO` → `TRAFFIC` (LuckyAds Extension label parity).
// β8 · stack TRAFFIC column header + (select + ⚡) vertically to match β6
//      rhythm.
//
// Grep-based per Ⓜ3 · attribute-scoped where relevant per Ⓜ4 CP-3 precedent.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const VIEW = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'AdsFlatView.tsx');

const src = readFileSync(VIEW, 'utf8');

// Isolate the advertiser-mode header block: everything between the first
// `{isAdvertiser && (` opening and its `)}` close pair that wraps the DOMAIN th.
function extractAdvertiserModeHeaders() {
  // The Advertiser-mode block wraps the two `<th>{isAdvertiser && …}</th>`
  // sections. Grab the substring between the first isAdvertiser open and the
  // PREVIEW th which follows the pair.
  const startIdx = src.indexOf('{isAdvertiser && (');
  assert.ok(startIdx > 0, 'first {isAdvertiser && ( block must exist');
  const previewIdx = src.indexOf('<th style={th}>PREVIEW</th>');
  assert.ok(previewIdx > startIdx, 'PREVIEW anchor must follow the advertiser-mode block');
  return src.slice(startIdx, previewIdx);
}

const advHeaders = extractAdvertiserModeHeaders();

test('β5 · Extract-all button has no `title` attribute (label + icon carry meaning)', () => {
  // Isolate the Extract-all button: from its onClick={p.onExtractAllDomains}
  // back to its opening <button> tag.
  const anchor = advHeaders.indexOf('onClick={p.onExtractAllDomains}');
  assert.ok(anchor > 0, 'Extract-all button must exist');
  const before = advHeaders.slice(0, anchor);
  const btnOpen = before.lastIndexOf('<button');
  const btnClose = advHeaders.indexOf('</button>', anchor);
  const buttonBlock = advHeaders.slice(btnOpen, btnClose);
  assert.doesNotMatch(buttonBlock, /title="/, 'Extract-all button must not carry `title=` attribute');
});

test('β5 · Traffic ⚡ quick-filter button has no `title` attribute', () => {
  const anchor = advHeaders.indexOf('onClick={p.onBulkExtractTraffic}');
  assert.ok(anchor > 0, 'bulk-extract-traffic button must exist');
  const before = advHeaders.slice(0, anchor);
  const btnOpen = before.lastIndexOf('<button');
  const btnClose = advHeaders.indexOf('</button>', anchor);
  const buttonBlock = advHeaders.slice(btnOpen, btnClose);
  assert.doesNotMatch(buttonBlock, /title="/, 'bulk-extract-traffic button must not carry `title=` attribute');
});

test('β5 · Traffic <select> RETAINS its `title` (icon-less range picker, needs label)', () => {
  // The select's opening tag spans multiple lines (arrow-function props confuse
  // a first-`>` slice). Slice up to the first <option> instead — the title
  // attribute must land inside that window.
  const anchor = advHeaders.indexOf('<select');
  assert.ok(anchor > 0, 'Traffic select must exist');
  const optionIdx = advHeaders.indexOf('<option', anchor);
  assert.ok(optionIdx > anchor, 'select must open before its options');
  const selectOpenTag = advHeaders.slice(anchor, optionIdx);
  assert.match(selectOpenTag, /title="Lọc theo Traffic\/mo"/, 'select title preserved (icon-less control)');
});

test('β6 · DOMAIN column header stacks label + Extract-all button vertically', () => {
  // The DOMAIN th holds a flex-col container carrying <span>DOMAIN</span>
  // followed by the Extract-all button.
  const domainThStart = advHeaders.indexOf('<th style={th}>');
  assert.ok(domainThStart >= 0, 'DOMAIN <th style={th}> must exist');
  const domainThClose = advHeaders.indexOf('</th>', domainThStart);
  const domainTh = advHeaders.slice(domainThStart, domainThClose);
  assert.match(domainTh, /flexDirection:\s*'column'/, 'DOMAIN th wraps children in flex-col container');
  assert.match(domainTh, /<span>DOMAIN<\/span>/, 'DOMAIN label rendered as its own <span>');
  assert.match(domainTh, /Extract all/, 'Extract-all button follows the label inside the stack');
});

test('β7 · header renders TRAFFIC (LuckyAds parity) — no TRAFFIC/MO left as a rendered label', () => {
  // The rendered header label lives in a <span>. The WHY-comment referencing
  // the old `TRAFFIC/MO` name is legitimate documentation (records what was
  // renamed) and the select's tooltip `Lọc theo Traffic/mo` describes the
  // numeric-range filter (kept by β5 rule — select is icon-less).
  assert.match(advHeaders, /<span>TRAFFIC<\/span>/, 'TRAFFIC label present in stacked header');
  assert.doesNotMatch(advHeaders, /<span>TRAFFIC\/MO<\/span>/, '<span>TRAFFIC/MO</span> rendered label must be gone');
});

test('β8 · TRAFFIC column header stacks label + (select + ⚡) vertically', () => {
  // Isolate the TRAFFIC <th> — it uses ...th, textAlign: 'center'.
  const trafficThStart = advHeaders.indexOf("textAlign: 'center'");
  assert.ok(trafficThStart > 0, 'TRAFFIC th (center-aligned) must exist');
  const before = advHeaders.slice(0, trafficThStart);
  const thOpen = before.lastIndexOf('<th');
  const thClose = advHeaders.indexOf('</th>', trafficThStart);
  const trafficTh = advHeaders.slice(thOpen, thClose);
  assert.match(trafficTh, /flexDirection:\s*'column'/, 'TRAFFIC th wraps children in flex-col container');
  assert.match(trafficTh, /<span>TRAFFIC<\/span>/, 'TRAFFIC label rendered as its own <span>');
  assert.match(trafficTh, /<select/, 'select rendered inside the TRAFFIC stack');
  assert.match(trafficTh, /onClick=\{p\.onBulkExtractTraffic\}/, '⚡ button rendered inside the TRAFFIC stack');
});
