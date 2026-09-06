// K-ADS-SCANNER-UX-EXTRACT · CP-3 · G-13 OKLCH adjacency guard for D357 palette.
//
// S-17 · Hai chặng liền kề cách nhau <25° góc sắc (OKLCH) = CẤM.
// Ads Scanner filter chip row places Đang chạy (--cat-orange #e14a0e) next to
// Winner (--cat-green #047857) next to VIP (--cat-violet #6d28d9). Compute pairwise
// OKLCH hue distance; assert every adjacent pair ≥ 25°.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hueDistanceOKLCH } from '../_lib/oklch.mjs';

// Source: src/app/globals.css line 336-338 --cat-<slot>-stroke (solid).
const CAT_ORANGE = '#e14a0e';
const CAT_GREEN  = '#047857';
const CAT_VIOLET = '#6d28d9';

const MIN_HUE = 25;

test('g13 · D357 · Đang chạy (orange) vs Winner (green) hue adjacency ≥ 25°', () => {
  const d = hueDistanceOKLCH(CAT_ORANGE, CAT_GREEN);
  assert.ok(d >= MIN_HUE, `orange ↔ green hue distance ${d.toFixed(2)}° must be ≥ ${MIN_HUE}° (S-17)`);
});

test('g13 · D357 · Winner (green) vs VIP (violet) hue adjacency ≥ 25°', () => {
  const d = hueDistanceOKLCH(CAT_GREEN, CAT_VIOLET);
  assert.ok(d >= MIN_HUE, `green ↔ violet hue distance ${d.toFixed(2)}° must be ≥ ${MIN_HUE}° (S-17)`);
});

test('g13 · D357 · Đang chạy (orange) vs VIP (violet) hue adjacency ≥ 25°', () => {
  const d = hueDistanceOKLCH(CAT_ORANGE, CAT_VIOLET);
  assert.ok(d >= MIN_HUE, `orange ↔ violet hue distance ${d.toFixed(2)}° must be ≥ ${MIN_HUE}° (S-17)`);
});
