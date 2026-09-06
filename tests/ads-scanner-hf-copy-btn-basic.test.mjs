// K-ADS-SCANNER-HF-α · CP-1 · D365 · CopyBtn smoke.
//
// Grep-based per Ⓜ3 precedent. Verifies contract points that would silently
// drift if refactored: empty-value returns null, clipboard write, InlineToast
// wiring on both success + failure, a11y attributes, opacity graduation, and
// the `.lp-copy-btn` marker class hooked by globals.css row-hover selector.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const BTN = join(ROOT, 'src', 'components', 'copy', 'CopyBtn.tsx');
const CSS = join(ROOT, 'src', 'app', 'globals.css');

const src = readFileSync(BTN, 'utf8');
const css = readFileSync(CSS, 'utf8');

test('D365 · exports CopyBtn named component', () => {
  assert.match(src, /export function CopyBtn/, 'CopyBtn named export');
});

test('D365 · returns null for null / undefined / empty string (no wasted DOM node)', () => {
  assert.match(
    src,
    /if\s*\(\s*value\s*===\s*null\s*\|\|\s*value\s*===\s*undefined\s*\|\|\s*value\s*===\s*''\s*\)\s*return\s+null/,
    'empty-value guard returns null',
  );
});

test('D365 · uses navigator.clipboard.writeText for the copy op', () => {
  assert.match(src, /navigator\.clipboard\.writeText/, 'clipboard write');
});

test('D365 · signals InlineToast on both success + failure paths', () => {
  assert.match(src, /show\(\s*`Đã sao chép:/, 'success toast');
  assert.match(src, /show\(\s*'Không sao chép được'\s*,\s*'error'\s*\)/, 'error toast');
});

test('D365 · renders content_copy icon at size 13 (extension parity)', () => {
  assert.match(src, /Icon\s+name="content_copy"[^/>]*size=\{13\}/, 'content_copy 13px');
});

test('D365 · a11y — aria-label + title in Vietnamese', () => {
  assert.match(src, /aria-label="Sao chép"/, 'aria-label');
  assert.match(src, /title="Sao chép"/, 'title tooltip');
});

test('D365 · opacity graduation base .4 + button-hover 1', () => {
  assert.match(src, /opacity-40\b/, 'base opacity 40 (Tailwind = .4)');
  assert.match(src, /hover:opacity-100\b/, 'button-hover 100 (= 1.0)');
});

test('D365 · `.lp-copy-btn` marker class exposed for parent-selector row-hover hook', () => {
  assert.match(src, /className="lp-copy-btn/, 'marker class present on button');
});

test('D365 · globals.css defines row-hover .7 via tr:hover .lp-copy-btn', () => {
  assert.match(
    css,
    /tr:hover\s+\.lp-copy-btn\s*\{\s*opacity:\s*0?\.7\s*;/,
    'row-hover .7 CSS rule',
  );
});

test('D365 · trims echoed value to a bounded length in the success toast (avoids overlong feedback)', () => {
  assert.match(src, /MAX_ECHO\s*=\s*40\b/, 'MAX_ECHO = 40');
  assert.match(src, /trimEcho\(/, 'trimEcho helper invoked');
});

test('D365 · stops propagation + prevents default so a copy click cannot re-trigger row-level handlers', () => {
  assert.match(src, /e\.preventDefault\(\)/, 'preventDefault');
  assert.match(src, /e\.stopPropagation\(\)/, 'stopPropagation');
});
