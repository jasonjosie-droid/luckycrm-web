// K-ADS-SCANNER-UX-EXTRACT · CP-8 · D362 PreviewCell parity with LuckyAds Extension.
//
// Spec §7.7 verified via source grep (LKCRM has no RTL DOM-render infra).
// Manual QA verifies visual parity at CP-9 §8.3.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const PREVIEW = join(ROOT, 'src', 'components', 'preview', 'AdPreviewCell.tsx');

const src = readFileSync(PREVIEW, 'utf8');

test('D362 · wrapper is 230×76 (WRAPPER_W = 230 · CARD_MIN_H = 76)', () => {
  assert.match(src, /WRAPPER_W\s*=\s*230/, 'wrapper width must be 230');
  assert.match(src, /CARD_MIN_H\s*=\s*76/, 'card min-height must be 76');
  assert.match(src, /CARD_W\s*=\s*220/, 'inner card frame must be 220 wide');
});

test('D362 · img carries loading="lazy" (CLS-safe + bandwidth save)', () => {
  assert.match(src, /loading="lazy"/, 'img must have loading="lazy"');
});

test('D362 · img carries referrerPolicy="no-referrer" (Google CDN 403 avoidance)', () => {
  assert.match(src, /referrerPolicy="no-referrer"/, 'img must have referrerPolicy="no-referrer"');
});

test('D362 · img carries intrinsic width + height attrs (CLS stability · previewWidth fallback 300 · height fallback 160)', () => {
  assert.match(src, /width=\{previewWidth\s*\|\|\s*300\}/, 'width attr with fallback 300');
  assert.match(src, /height=\{previewHeight\s*\|\|\s*160\}/, 'height attr with fallback 160');
});

test('D362 · img onError swaps to fallback state (setImgError · NOT display:none hide)', () => {
  assert.match(src, /onError=\{\(\)\s*=>\s*setImgError\(true\)\}/, 'onError must set imgError=true (state swap)');
  assert.doesNotMatch(src, /style\.display\s*=\s*'none'/, 'onError must NOT hide img via style.display=none (D362 GUARD)');
});

test('D362 · card frame ALWAYS renders (no `safe ? <div> : null` — frame lives outside safe check)', () => {
  // Frame div has minHeight = CARD_MIN_H · rendered whether image is present or not.
  assert.match(src, /width:\s*CARD_W,\s*minHeight:\s*CARD_MIN_H/, 'card frame must be always rendered with fixed dims');
});

test('D362 · 3-way title fallback: adTitles[0] || advertiser || "Creative"', () => {
  assert.match(src, /adTitles && adTitles\.length > 0[\s\S]{0,60}adTitles\[0\][\s\S]{0,80}\|\|\s*advertiser[\s\S]{0,40}\|\|\s*'Creative'/, '3-way title fallback');
});

test('D362 · 3-way description fallback: adDescriptions[0] || (dynamicPreviewUrl ? "Dynamic preview" : "Không có preview ảnh")', () => {
  assert.match(src, /adDescriptions && adDescriptions\.length > 0[\s\S]{0,100}\|\|[\s\S]{0,120}dynamicPreviewUrl\s*\?\s*'Dynamic preview'\s*:\s*'Không có preview ảnh'/, '3-way description fallback');
});

test('D362 · owner badge fix: role="img" aria-label + title (not the "Owner (isOwner=true)" dev-scaffolding leak)', () => {
  assert.match(src, /role="img"/, 'owner badge role="img"');
  assert.match(src, /aria-label="Chủ sở hữu"/, 'owner badge aria-label');
  assert.match(src, /title="Chủ sở hữu"/, 'owner badge title');
  assert.doesNotMatch(src, /title="Owner \(isOwner=true\)"/, 'dev-scaffolding title leak must be removed');
});

test('D362 · owner badge Icon aria-hidden={true} (decorative)', () => {
  assert.match(src, /Icon\s+name="check_circle"[^>]*aria-hidden=\{true\}/, 'inner Icon must be aria-hidden');
});

test('D362 · alt text = advertiser name, not empty string', () => {
  assert.match(src, /alt=\{altText\}/, 'alt attr uses altText var');
  assert.match(src, /altText\s*=\s*advertiser\s*\|\|\s*'Ad creative preview'/, 'altText fallback shape');
  assert.doesNotMatch(src, /alt=""/, 'empty alt forbidden (D362 fix)');
});

test('D362 · PreviewCell exports both primary + AdPreviewCell alias (O7 backward compat)', () => {
  assert.match(src, /export function PreviewCell/, 'PreviewCell primary export');
  assert.match(src, /export\s*\{\s*PreviewCell as AdPreviewCell\s*\}/, 'AdPreviewCell alias export');
});

test('D362 · uses theme tokens only (no literal #hex · theme-guard §1g compliant)', () => {
  const hexLiteral = src.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  // Comments may reference hex in rationale; strip comments first.
  const stripped = src
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  const inCodeHex = stripped.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.equal(inCodeHex.length, 0, `PreviewCell code contains ${inCodeHex.length} literal hex: ${inCodeHex.join(', ')}`);
  // Sanity: mention count via full-src for docs.
  void hexLiteral;
});
