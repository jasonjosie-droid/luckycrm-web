#!/usr/bin/env node
// K-AOD-M4-DRIFT-HF · γ block · 3 drift fixes on offer 42 populated shape.
// Source-truth guards for the code shape Master 4 audit + Jason mắt-6 flagged
// after kỳ 2 SHIP at main 2360a696. Each assertion reads the actual TSX/CSS
// bytes (not a snapshot) so a rewrite that reintroduces the drift breaks CI.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const PROFILE_FORM = readFileSync(
  join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'ProfileForm.tsx'),
  'utf8',
);
const PANEL_CLIENT = readFileSync(
  join(ROOT, 'src', 'components', 'enrichment', 'panel.client.tsx'),
  'utf8',
);
const AOD_CSS = readFileSync(
  join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', 'affiliate-offer-detail-v2.css'),
  'utf8',
);
const GLOBALS = readFileSync(join(ROOT, 'src', 'app', 'globals.css'), 'utf8');

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}
const PROFILE_FORM_NC = stripComments(PROFILE_FORM);
const PANEL_CLIENT_NC = stripComments(PANEL_CLIENT);
const AOD_CSS_NC = stripComments(AOD_CSS);
const GLOBALS_NC = stripComments(GLOBALS);

// ── γ-P1 · rating widget · shared input-shape + amber tokens ────────────────

test('γ-P1a · rating widget wraps input + stars in a single .aod-rating-shape', () => {
  const start = PROFILE_FORM_NC.indexOf('label="Đánh giá"');
  assert.ok(start > -1, 'Đánh giá field not found');
  // Close the FieldSkin by matching the paired </FieldSkin>. The rating region
  // is the JSX between the label prop and the next </FieldSkin>.
  const end = PROFILE_FORM_NC.indexOf('</FieldSkin>', start);
  const region = PROFILE_FORM_NC.slice(start, end);
  assert.match(region, /className="aod-rating-shape"/, 'shared input-shape wrapper missing');
  assert.match(region, /className="aod-rating__num"/, 'rating number input must use --num class inside shape');
  assert.match(region, /className="aod-rating__stars"/, 'rating stars container missing');
  assert.doesNotMatch(
    region,
    /className="aod-rating"[^_-]/,
    'legacy .aod-rating (two-box layout) must be removed',
  );
});

test('γ-P1b · amber star tokens minted in globals.css', () => {
  assert.match(
    GLOBALS_NC,
    /--aod-star-on:\s*#f59e0b/,
    '--aod-star-on must be #f59e0b (spec:430 amber-500)',
  );
  assert.match(
    GLOBALS_NC,
    /--aod-star-off:\s*#e4e4e7/,
    '--aod-star-off must be #e4e4e7 (spec:430 zinc-200)',
  );
});

test('γ-P1c · star CSS consumes amber tokens, not the TC-pass green', () => {
  const starRule = AOD_CSS_NC.match(/\.aod-rating__star\s*\{[^}]+\}/);
  const starOnRule = AOD_CSS_NC.match(/\.aod-rating__star--on\s*\{[^}]+\}/);
  assert.ok(starRule, '.aod-rating__star rule missing');
  assert.ok(starOnRule, '.aod-rating__star--on rule missing');
  assert.match(starRule[0], /var\(--aod-star-off\)/);
  assert.match(starOnRule[0], /var\(--aod-star-on\)/);
  assert.doesNotMatch(
    starOnRule[0],
    /--aod-enrich-chip-pass/,
    'stars must NOT reuse the TC-pass green (kỳ 2 drift)',
  );
});

// ── γ-P2 · TC1-TC4 chips live INSIDE the 2nd .aod-enrich-card ───────────────

test('γ-P2a · tcRow rendered inside the Traffic+Keyword+Register Link card', () => {
  // The second .aod-enrich-card is the one whose title is "Traffic + Keyword +
  // Register Link". Locate it, then confirm the tcRow appears BEFORE its `</dl>`
  // → `</div>` closer, i.e. inside the card body.
  const cardOpen = PANEL_CLIENT.indexOf('Traffic + Keyword + Register Link');
  assert.ok(cardOpen > -1, '2nd enrich card title marker missing');
  const cardEnd = PANEL_CLIENT.indexOf('</div>\n      </div>', cardOpen);
  assert.ok(cardEnd > -1, '2nd enrich card closing marker missing');
  const cardBody = PANEL_CLIENT.slice(cardOpen, cardEnd);
  assert.match(cardBody, /\{tcRow\}/, 'tcRow must be rendered INSIDE the 2nd enrich card');
});

test('γ-P2b · tcRow is NOT a sibling of .aod-enrich-body (must escape into the card)', () => {
  // The old layout looked like  </div>{'\n'}      </div>{'\n'}      {tcRow}
  // where the two </div> close the enrich-body. Assert that shape is gone.
  assert.doesNotMatch(
    PANEL_CLIENT,
    /<\/div>\s*<\/div>\s*\{tcRow\}/,
    'tcRow still rendering as sibling of .aod-enrich-body',
  );
});

test('γ-P2c · TC separator border-top uses the minted --aod-tc-sep token', () => {
  const tcRule = AOD_CSS.match(/\.aod-enrich-tc\s*\{[^}]+\}/);
  assert.ok(tcRule, '.aod-enrich-tc rule missing');
  assert.match(tcRule[0], /border-top:\s*1px solid var\(--aod-tc-sep\)/);
  assert.match(GLOBALS_NC, /--aod-tc-sep:\s*#f4f0fd/);
});

// ── γ-P3 · Hoa hồng & thanh toán · 2-col grid + Commission Mode not enrichLinked ─

test('γ-P3a · boxed FormGroup grid locks to 2 columns', () => {
  const boxedRule = AOD_CSS.match(
    /\.aod-form-group--boxed\s*>\s*\.aod-form-grid\s*\{[^}]+\}/,
  );
  assert.ok(boxedRule, 'boxed grid override rule missing');
  assert.match(
    boxedRule[0],
    /grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/,
    'spec:436 demands repeat(2, minmax(0, 1fr))',
  );
});

test('γ-P3b · Commission mode field has NO enrichLinked prop', () => {
  // Grep window: from the boxed FormGroup opening (title built from MONEY_LABELS.hoaHong)
  // to the next FormGroup ("Vận hành").
  const groupStart = PROFILE_FORM_NC.indexOf('MONEY_LABELS.hoaHong.label');
  assert.ok(groupStart > -1, 'Hoa hồng FormGroup anchor missing');
  const groupEnd = PROFILE_FORM_NC.indexOf('title="Vận hành"', groupStart);
  const window = PROFILE_FORM_NC.slice(groupStart, groupEnd);
  const cm = window.match(/label="Commission mode"[^>]*>/);
  assert.ok(cm, 'Commission mode field not found in Hoa hồng group');
  assert.doesNotMatch(cm[0], /\benrichLinked\b/, 'Commission mode must not carry enrichLinked (spec:437)');
});

test('γ-P3c · LIÊN KẾT QUÉT badge lives in the FormGroup header, not the grid', () => {
  const groupStart = PROFILE_FORM_NC.indexOf('MONEY_LABELS.hoaHong.label');
  const groupEnd = PROFILE_FORM_NC.indexOf('title="Vận hành"', groupStart);
  const window = PROFILE_FORM_NC.slice(groupStart, groupEnd);
  assert.match(window, /headerExtra=/, 'headerExtra prop must carry the LIÊN KẾT QUÉT badge');
  assert.match(window, /aod-badge--link-quet[\s\S]{0,400}LIÊN KẾT QUÉT/, 'LIÊN KẾT QUÉT copy missing from header');
});
