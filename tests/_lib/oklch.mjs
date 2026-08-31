// sRGB hex → OKLCH conversion. Björn Ottosson (https://bottosson.github.io/posts/oklab/).
// Shared helper for K-PALETTE-ROOT G-13 (mint-time report of pairwise minimum) and for
// consumer guards in -bd's block (per-spine adjacency assertion per S-17). Same
// "identical bytes across workers" discipline as tests/_lib/strip-comments.mjs. Do not
// clone this file inline into another test — import from here.

function srgbToLinear(v) {
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function hexToLinearSRGB(hex) {
  const h = hex.replace(/^#/, '');
  const full = h.length === 3
    ? h.split('').map((c) => c + c).join('')
    : h.length === 6 ? h : h.slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)];
}

function linearSRGBToOKLab(r, g, b) {
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);
  return [
    0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_, // L
    1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_, // a
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_, // b
  ];
}

export function hexToOKLCH(hex) {
  const [r, g, b] = hexToLinearSRGB(hex);
  const [L, a, bs] = linearSRGBToOKLab(r, g, b);
  const C = Math.sqrt(a * a + bs * bs);
  const H = (Math.atan2(bs, a) * 180) / Math.PI;
  return { L, C, H: H < 0 ? H + 360 : H };
}

function hexToRGB(hex) {
  const h = hex.replace(/^#/, '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.length === 6 ? h : h.slice(0, 6);
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

function rgbToHex(r, g, b) {
  const c = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/**
 * Composite `overHex` on top of `underHex` at given alpha, using sRGB linear
 * blend (what CSS actually does when it paints rgba() over a solid ground).
 * Returns lowercase hex like `#efd0d8`. Used by G-11 to verify that a
 * `--cat-<slot>-fill` token is the stroke's own hue @ α.18 on paper.
 */
export function compositeOnPaper(overHex, alpha, underHex = '#fafafa') {
  const [or, og, ob] = hexToRGB(overHex);
  const [ur, ug, ub] = hexToRGB(underHex);
  const r = alpha * or + (1 - alpha) * ur;
  const g = alpha * og + (1 - alpha) * ug;
  const b = alpha * ob + (1 - alpha) * ub;
  return rgbToHex(r, g, b);
}

/**
 * WCAG 2.x relative luminance for an sRGB hex color.
 * Formula: 0.2126·R_lin + 0.7152·G_lin + 0.0722·B_lin where each channel
 * is srgbToLinear(component/255). Validated against WCAG reference pairs
 * (black/white 21.00, #767676/white 4.54, #949494/white 3.02).
 * Added by K-CR-TRUTH for G-15; consumer guards may import too. No L-02
 * second copy — this is the single home.
 */
export function luminanceSRGB(hex) {
  const [r, g, b] = hexToRGB(hex);
  return 0.2126 * srgbToLinear(r / 255) + 0.7152 * srgbToLinear(g / 255) + 0.0722 * srgbToLinear(b / 255);
}

/**
 * WCAG 2.x contrast ratio between two sRGB hex colors. Returns NaN on
 * unparseable input (callers can `Number.isFinite()` guard). Formula
 * (L_hi + 0.05) / (L_lo + 0.05). Also validated against known pairs.
 */
export function contrastRatio(hexA, hexB) {
  const La = luminanceSRGB(hexA);
  const Lb = luminanceSRGB(hexB);
  if (!Number.isFinite(La) || !Number.isFinite(Lb)) return NaN;
  const [hi, lo] = La > Lb ? [La, Lb] : [Lb, La];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Absolute per-channel distance between two sRGB hexes (Chebyshev). Returns
 * Infinity on unparseable input. Callers pick a tolerance appropriate to the
 * intended use — a rounding-tolerant check permits 1-2 units, a coarse check
 * up to 8 or so.
 */
export function channelDistanceSRGB(hexA, hexB) {
  const A = hexToRGB(hexA);
  const B = hexToRGB(hexB);
  if (A.some((v) => Number.isNaN(v)) || B.some((v) => Number.isNaN(v))) return Infinity;
  return Math.max(Math.abs(A[0] - B[0]), Math.abs(A[1] - B[1]), Math.abs(A[2] - B[2]));
}

/**
 * Hue distance in degrees between two sRGB hex colors, wrapped to [0, 180].
 * Returns Infinity if either input is unparseable (guard callers should assert
 * Number.isFinite() before comparing to thresholds).
 */
export function hueDistanceOKLCH(hexA, hexB) {
  const A = hexToOKLCH(hexA).H;
  const B = hexToOKLCH(hexB).H;
  if (!Number.isFinite(A) || !Number.isFinite(B)) return Infinity;
  const d = Math.abs(A - B);
  return d > 180 ? 360 - d : d;
}
