// D364 (as partial-superseded by D366) · InlineToast smoke.
//
// Grep-based per Ⓜ3 precedent (LKCRM has no RTL DOM-render infra; tests are
// Node-mjs source-truth assertions). Verifies contract points that would
// silently drift if refactored: viewport-fixed anchor at bottom-center
// (D366 GUARD, replacing D364's positioned-parent anchor), 1.5s auto-dismiss
// (D366 timing, replacing D364's 3s), three semantic types with distinct
// stripes, a11y attributes, and the reduced-motion no-op override.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const TOAST = join(ROOT, 'src', 'components', 'toast', 'InlineToast.tsx');
const CSS = join(ROOT, 'src', 'app', 'globals.css');

const src = readFileSync(TOAST, 'utf8');
const css = readFileSync(CSS, 'utf8');

test('D364 · exports InlineToastProvider + useInlineToast', () => {
  assert.match(src, /export function InlineToastProvider/, 'Provider named export');
  assert.match(src, /export function useInlineToast/, 'hook named export');
});

test('D366 · toast is viewport-fixed at bottom-center (partial-supersedes D364 anchor)', () => {
  // Static class constant carries the anchoring intent.
  const staticMatch = src.match(/TOAST_STATIC_CLASSES\s*=\s*([\s\S]+?);/);
  assert.ok(staticMatch, 'TOAST_STATIC_CLASSES constant must exist');
  const classes = staticMatch[1];
  assert.match(classes, /\bfixed\b/, 'position: fixed in TOAST_STATIC_CLASSES (D366)');
  assert.match(classes, /\bbottom-4\b/, 'bottom-4 anchor');
  assert.match(classes, /\bleft-1\/2\b/, 'left-1/2 + -translate-x-1/2 centering');
  assert.doesNotMatch(classes, /\babsolute\b/, 'D364 absolute anchor dropped by D366');
});

test('D366 · auto-dismisses after 1500ms via setTimeout (partial-supersedes D364 timing)', () => {
  // Non-greedy body match so the arrow function `() => setToast(null)` is allowed.
  assert.match(src, /setTimeout\([\s\S]+?,\s*1500\s*\)/, '1.5s auto-dismiss timer (D366)');
  assert.doesNotMatch(src, /setTimeout\([\s\S]+?,\s*3000\s*\)/, 'D364 3s timing dropped by D366');
});

test('D364 · exports the three semantic types (ok | warn | error)', () => {
  assert.match(src, /'ok'\s*\|\s*'warn'\s*\|\s*'error'/, 'ToastType union');
});

test('D364 · distinct border-l-status-*-fg stripe per type', () => {
  assert.match(src, /border-l-status-good-fg/, 'ok → good stripe');
  assert.match(src, /border-l-status-warn-fg/, 'warn → warn stripe');
  assert.match(src, /border-l-status-bad-fg/, 'error → bad stripe');
});

test('D364 · a11y — role=status + aria-live=polite', () => {
  assert.match(src, /role="status"/, 'role="status"');
  assert.match(src, /aria-live="polite"/, 'aria-live="polite"');
});

test('D364 · icon per type is a valid IconName from the registry', () => {
  // Icon registry (icons.tsx) contains: check_circle, warning, cancel, close.
  // (`error` slug is intentionally absent — Ⓜ candidate; `cancel` stands in.)
  assert.match(src, /check_circle/, 'ok icon');
  assert.match(src, /warning/, 'warn icon');
  assert.match(src, /cancel/, 'error icon (Icon registry stand-in for "error")');
});

test('D364 · hook throws outside its Provider (fail-loud on wiring bug)', () => {
  assert.match(src, /throw new Error\([^)]*InlineToastProvider/, 'hook guard');
});

test('D364 · slideup keyframe present in globals.css', () => {
  assert.match(css, /@keyframes\s+lp-toast-slideup\b/, 'keyframe declared');
  assert.match(css, /\.lp-toast-anim\s*\{\s*animation:\s*lp-toast-slideup\b/, 'anim class binds keyframe');
});

test('D364 · reduced-motion honored — .lp-toast-anim animation:none inside a prefers-reduced-motion block', () => {
  // The animation:none rule must live inside a @media (prefers-reduced-motion: reduce) block.
  const reducedMotionBlocks = css.match(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)\s*\{[\s\S]*?\n\}/g) || [];
  const anyBlockDisablesToast = reducedMotionBlocks.some((b) => /\.lp-toast-anim\s*\{\s*animation:\s*none\s*;/.test(b));
  assert.equal(anyBlockDisablesToast, true, '.lp-toast-anim { animation: none; } must appear inside a prefers-reduced-motion:reduce block');
});
