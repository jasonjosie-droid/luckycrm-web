// K-ADS-SCANNER-HF-β · CP-4 · β1 parent header widths + β2 #CR → ADS rename.
//
// β1 · ADVERTISER col was fully flex; long names ate the row and squeezed
// ID / #CR / date. Cap at minWidth 240 · maxWidth 320. Bump #CR from 70 to 80.
// β2 · Rename "# CR" → "ADS" to match LuckyAds Extension label; no other
// consumer references the old string (grep-verified pre-cook).
//
// Grep-based per Ⓜ3 · Node-mjs source-truth.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const ACCORDION = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'AdvertisersAccordionView.tsx');

const src = readFileSync(ACCORDION, 'utf8');

test('β1 · ParentColgroup caps ADVERTISER width (minWidth 240 · maxWidth 320)', () => {
  // Isolate the ParentColgroup function body — the 3rd <col> should carry the
  // ADVERTISER width clamp (checkbox 44 · chevron 40 · ADVERTISER clamp · …).
  const bodyMatch = src.match(/function ParentColgroup\(\)[\s\S]+?\}\s*\n/);
  assert.ok(bodyMatch, 'ParentColgroup function must exist');
  const body = bodyMatch[0];
  assert.match(body, /<col style=\{\{\s*minWidth:\s*240,\s*maxWidth:\s*320\s*\}\}/, 'ADVERTISER col must carry minWidth: 240, maxWidth: 320');
  // ADS col bumped 70 → 80 to fit 3-digit range.
  assert.match(body, /<col style=\{\{\s*width:\s*80\s*\}\}/, 'ADS col must be width 80 (was 70)');
  assert.doesNotMatch(body, /<col style=\{\{\s*width:\s*70\s*\}\}/, 'old width 70 ADS col must be gone');
  // Checkbox + chevron + ID + date + action widths unchanged.
  assert.match(body, /<col style=\{\{\s*width:\s*44\s*\}\}/, 'checkbox width 44 preserved');
  assert.match(body, /<col style=\{\{\s*width:\s*40\s*\}\}/, 'chevron width 40 preserved');
  assert.match(body, /<col style=\{\{\s*width:\s*220\s*\}\}/, 'ID width 220 preserved');
  assert.match(body, /<col style=\{\{\s*width:\s*150\s*\}\}/, 'HIỂN THỊ GẦN NHẤT width 150 preserved');
});

test('β2 · parent header renders ADS (not #CR)', () => {
  assert.match(src, /<th[^>]*>ADS<\/th>/, 'ADS header cell present');
  assert.doesNotMatch(src, /<th[^>]*>#\s*CR<\/th>/, '#CR header cell removed');
});

test('β2 · file header + colgroup comment updated to say ADS (no stale #CR references in comments)', () => {
  // Comments in code are the second source of drift — a stale "# CR" doc-comment
  // survives grep sweeps and lies about anatomy. Verify both surface + doc.
  assert.doesNotMatch(src, /#\s*CR\s+\d+px/, 'colgroup WHY-comment must not reference the old "# CR N-px" label');
  assert.doesNotMatch(src, /ADVERTISER\s+·\s+ID\s+·\s+#\s*CR/, 'file header comment must not list "# CR" as a col name');
  assert.match(src, /ADVERTISER\s+·\s+ID\s+·\s+ADS/, 'file header comment must list ADS instead');
});
