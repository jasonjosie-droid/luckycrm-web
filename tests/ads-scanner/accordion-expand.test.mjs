// K-ADS-SCANNER-UX-EXTRACT · CP-4 · Advertisers accordion contract (H10 a11y).
//
// Contract:
//   Parent row 7 cols · child region wrapped in <tr id role="region" aria-labelledby>
//   Chevron <button aria-expanded aria-controls>
//   Global expand-all / collapse-all toolbar with aria-pressed
//   Row-click toggle fires on Enter/Space via tabindex=0 role="button"
//   Child rows lazy-render (Set expandedAdvertisers · fetch children on expand)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const ACCORDION_VIEW = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'AdvertisersAccordionView.tsx');
const GENERIC = join(ROOT, 'src', 'components', 'accordion', 'AccordionListView.tsx');

const advSrc = readFileSync(ACCORDION_VIEW, 'utf8');
const genSrc = readFileSync(GENERIC, 'utf8');

test('accordion · chevron button carries aria-expanded + aria-controls (H10)', () => {
  assert.match(advSrc, /aria-expanded=\{ctx\.isExpanded\}/, 'chevron missing aria-expanded');
  assert.match(advSrc, /aria-controls=\{ctx\.childRegionId\}/, 'chevron missing aria-controls');
});

test('accordion · child region <tr id role="region" aria-labelledby> (H10)', () => {
  assert.match(genSrc, /<tr\s+id=\{childRegionId\}\s+role="region"\s+aria-labelledby=\{parentId\}/,
    'generic AccordionListView must wrap child region with a11y triple');
});

test('accordion · parent row cell tabindex=0 role="button" + keyboard toggle Enter/Space (M22)', () => {
  assert.match(advSrc, /tabIndex=\{0\}[\s\S]{0,80}role="button"/, 'parent name cell missing keyboard entry point');
  assert.match(advSrc, /e\.key === 'Enter'\s*\|\|\s*e\.key === ' '/, 'keyboard handler missing Enter/Space check');
});

test('accordion · toolbar Mở rộng tất cả / Thu gọn tất cả with aria-pressed (H10)', () => {
  assert.match(genSrc, /Mở rộng tất cả/);
  assert.match(genSrc, /Thu gọn tất cả/);
  const pressedHits = (genSrc.match(/aria-pressed=/g) || []).length;
  assert.ok(pressedHits >= 2, `expected ≥2 aria-pressed (expand + collapse), got ${pressedHits}`);
});

test('accordion · fetchChildren lazy-loads (Set expandedAdvertisers, no eager fetch)', () => {
  assert.match(genSrc, /if\s*\(!childrenMap\.has\(key\)\)\s*void\s+loadChildren/, 'lazy load pattern missing');
});

test('accordion · child fetch reuses /api/ads-scanner/creatives with advertiserId + view=ads', () => {
  assert.match(advSrc, /\/api\/ads-scanner\/creatives/, 'child fetch missing /api/ads-scanner/creatives');
  assert.match(advSrc, /p\.set\('view',\s*'ads'\)/, 'child fetch must request view=ads');
  assert.match(advSrc, /p\.set\('advertiserId'/, 'child fetch must scope by advertiserId');
});

test('accordion · child rows 7 columns (Q92 A: checkbox · PREVIEW · AD NAME · HIỂN THỊ LẦN ĐẦU · HIỂN THỊ GẦN NHẤT · NGÀY · ↗)', () => {
  // Count <td> in the renderChildRow body.
  const childRenderMatch = advSrc.match(/renderChildRow=\{\(ad\)[\s\S]*?<\/tr>\s*\)\}/);
  assert.ok(childRenderMatch, 'renderChildRow body extractable');
  const tdCount = (childRenderMatch[0].match(/<td\b/g) || []).length;
  assert.equal(tdCount, 7, `expected 7 child <td>, got ${tdCount}`);
});

test('accordion · NO persistExpandKey passed (Q92 A semantic reset per scan)', () => {
  assert.doesNotMatch(advSrc, /persistExpandKey=/, 'AdvertisersAccordionView must NOT persist expand state (Q92 A)');
});
