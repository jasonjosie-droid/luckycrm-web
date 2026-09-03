#!/usr/bin/env node
// kt-ds-g24-variant-block · K-DS-GUARD (NGƯỠNG) · G-24 · BD-10 · DR-11 + DR-39
//
// SOURCE: §DS-3 BỔ SUNG G-24 · BD-10 · DR-11 (daisyUI · L3 · variant color = 2 params,
//        states derived via color-mix) · DR-39 (chakra · L3 · three orthogonal axes
//        size × variant × colorPalette; variant block does NOT contain raw colors) ·
//        K-DS_EXECUTOR "Phán ca 10 · L3 group new-guard sequence" · new-guard #1 of 4.
//
// LUẬT (G-24 · BD-10 · DR-11 + DR-39): a rule inside `@layer lp.variant { … }` must
// declare AT MOST 2 declarations AND MUST NOT contain a raw color literal. States
// (hover / active / focus) are DERIVED from the two palette pointers via color-mix
// or by reading from the --p-* bridge (single source per palette family).
//
// Detection (per rule inside @layer lp.variant):
//   RED clause 1 (>2 decls)  · rule with more than 2 property declarations
//   RED clause 2 (raw color) · any decl value contains #hex, rgb(), rgba(), hsl(),
//                              hsla(), oklch(), oklab(), hwb(), lab(), lch(), color(),
//                              OR a CSS named color literal other than the reserved
//                              keywords {transparent, currentColor, inherit, initial,
//                              unset, revert, revert-layer, none, auto}.
//
// Ⓜ RED→GREEN (fixture-driven via pure fn · no src/ mutation):
//   RED   · scanForVariantViolations(`@layer lp.variant { .x { background: #fff; } }`)
//           → returns 1 hit (raw-color-hex clause)
//   GREEN · scanForVariantViolations(`@layer lp.variant { .x { --btn-bg: var(--p-solid); } }`)
//           → returns 0 hits
//
// Bootstrap baseline: whatever variant-block rules currently violate. That set IS the
// DR-11 · DR-39 red map for DS-4's variant-block collapse; the sweep shrinks each
// variant to (--btn-bg, --btn-fg) with color-mix-derived states.

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g24-variant-block.txt');
const TAG = '[kt-ds-g24-variant-block · G-24 · BD-10 · DR-11+DR-39]';

const MAX_DECLS = 2;

// CSS-wide keywords + a handful of paint keywords that are legitimate in a
// variant rule (declaring `background: transparent` is not "a raw color").
const RESERVED_KEYWORDS = new Set([
  'transparent', 'currentcolor', 'inherit', 'initial', 'unset',
  'revert', 'revert-layer', 'none', 'auto',
]);

// CSS3 named colors (147 · rebeccapurple included). Any of these appearing as
// a standalone identifier inside a variant-rule decl value is a raw-color hit.
const NAMED_COLORS = new Set([
  'aliceblue', 'antiquewhite', 'aqua', 'aquamarine', 'azure', 'beige', 'bisque',
  'black', 'blanchedalmond', 'blue', 'blueviolet', 'brown', 'burlywood',
  'cadetblue', 'chartreuse', 'chocolate', 'coral', 'cornflowerblue', 'cornsilk',
  'crimson', 'cyan', 'darkblue', 'darkcyan', 'darkgoldenrod', 'darkgray',
  'darkgreen', 'darkgrey', 'darkkhaki', 'darkmagenta', 'darkolivegreen',
  'darkorange', 'darkorchid', 'darkred', 'darksalmon', 'darkseagreen',
  'darkslateblue', 'darkslategray', 'darkslategrey', 'darkturquoise',
  'darkviolet', 'deeppink', 'deepskyblue', 'dimgray', 'dimgrey', 'dodgerblue',
  'firebrick', 'floralwhite', 'forestgreen', 'fuchsia', 'gainsboro',
  'ghostwhite', 'gold', 'goldenrod', 'gray', 'green', 'greenyellow', 'grey',
  'honeydew', 'hotpink', 'indianred', 'indigo', 'ivory', 'khaki', 'lavender',
  'lavenderblush', 'lawngreen', 'lemonchiffon', 'lightblue', 'lightcoral',
  'lightcyan', 'lightgoldenrodyellow', 'lightgray', 'lightgreen', 'lightgrey',
  'lightpink', 'lightsalmon', 'lightseagreen', 'lightskyblue', 'lightslategray',
  'lightslategrey', 'lightsteelblue', 'lightyellow', 'lime', 'limegreen',
  'linen', 'magenta', 'maroon', 'mediumaquamarine', 'mediumblue', 'mediumorchid',
  'mediumpurple', 'mediumseagreen', 'mediumslateblue', 'mediumspringgreen',
  'mediumturquoise', 'mediumvioletred', 'midnightblue', 'mintcream', 'mistyrose',
  'moccasin', 'navajowhite', 'navy', 'oldlace', 'olive', 'olivedrab', 'orange',
  'orangered', 'orchid', 'palegoldenrod', 'palegreen', 'paleturquoise',
  'palevioletred', 'papayawhip', 'peachpuff', 'peru', 'pink', 'plum',
  'powderblue', 'purple', 'rebeccapurple', 'red', 'rosybrown', 'royalblue',
  'saddlebrown', 'salmon', 'sandybrown', 'seagreen', 'seashell', 'sienna',
  'silver', 'skyblue', 'slateblue', 'slategray', 'slategrey', 'snow',
  'springgreen', 'steelblue', 'tan', 'teal', 'thistle', 'tomato', 'turquoise',
  'violet', 'wheat', 'white', 'whitesmoke', 'yellow', 'yellowgreen',
]);

function walkCss(dir, out) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walkCss(p, out);
    else if (extname(name).toLowerCase() === '.css') out.push(p);
  }
}

// Detect a raw color in a declaration value. Returns null if clean, else
//   { kind: 'hex'|'rgb'|'rgba'|'hsl'|'hsla'|'oklch'|'oklab'|'hwb'|'lab'|'lch'|'color'|'named', sample: string }
export function detectRawColor(value) {
  const v = value.toLowerCase();
  // #hex — 3/4/6/8 digits
  const mHex = v.match(/#[0-9a-f]{3,8}\b/);
  if (mHex) return { kind: 'hex', sample: mHex[0] };
  // color functions
  const mFn = v.match(/\b(rgb|rgba|hsl|hsla|oklch|oklab|hwb|lab|lch|color)\s*\(/);
  if (mFn) return { kind: mFn[1], sample: `${mFn[1]}(...)` };
  // named colors — tokenize bare identifiers and check against the CSS3 set.
  // Skip identifiers appearing as a function head (e.g. `var(...)`) or the
  // reserved-keywords set.
  const identRx = /\b([a-z][a-z0-9-]*)\b/g;
  let m;
  while ((m = identRx.exec(v)) !== null) {
    const name = m[1];
    const nextCh = v[m.index + name.length];
    if (nextCh === '(') continue; // function head, not a color literal
    if (RESERVED_KEYWORDS.has(name)) continue;
    if (NAMED_COLORS.has(name)) return { kind: 'named', sample: name };
  }
  return null;
}

// Pure fn: given a CSS text (comment-stripped by caller for real files;
// short synthetic fragments pass straight through), return
//   Array<{ line, selector, declCount, violations: Array<{kind, sample?, prop?, extra?}> }>
// for every rule inside `@layer lp.variant { … }` that has any RED condition.
export function scanForVariantViolations(cssText) {
  const hits = [];
  const text = cssText;

  const layerRx = /@layer\s+lp\.variant\s*\{/g;
  let lm;
  while ((lm = layerRx.exec(text)) !== null) {
    const layerStart = lm.index + lm[0].length; // position just past `{`
    let depth = 1;
    let i = layerStart;
    while (i < text.length && depth > 0) {
      const ch = text[i];
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      i++;
    }
    const layerEnd = i - 1;
    const layerBody = text.slice(layerStart, layerEnd);

    // Walk rules inside the layer body.
    let cursor = 0;
    while (cursor < layerBody.length) {
      const openBrace = layerBody.indexOf('{', cursor);
      if (openBrace < 0) break;
      const selector = layerBody.slice(cursor, openBrace).trim();
      if (!selector) { cursor = openBrace + 1; continue; }
      let d = 1;
      let j = openBrace + 1;
      while (j < layerBody.length && d > 0) {
        const ch = layerBody[j];
        if (ch === '{') d++;
        else if (ch === '}') d--;
        j++;
      }
      const closeBrace = j - 1;
      const ruleBody = layerBody.slice(openBrace + 1, closeBrace);
      cursor = closeBrace + 1;

      // Extract declarations — property is either `--custom-name` or a
      // standard CSS property (`background`, `border-color`, `padding`, …).
      const declRx = /(--[a-zA-Z][a-zA-Z0-9-]*|[a-zA-Z-][a-zA-Z0-9-]*)\s*:\s*([^;]+?)\s*(?:;|$)/g;
      const decls = [];
      let dm;
      while ((dm = declRx.exec(ruleBody)) !== null) {
        decls.push({ prop: dm[1].trim(), value: dm[2].trim() });
      }

      const violations = [];
      if (decls.length > MAX_DECLS) {
        violations.push({ kind: 'decl-count', extra: `${decls.length} decls (>${MAX_DECLS})` });
      }
      for (const d of decls) {
        const raw = detectRawColor(d.value);
        if (raw) violations.push({ kind: `raw-color-${raw.kind}`, sample: raw.sample, prop: d.prop });
      }

      if (violations.length > 0) {
        const absPos = layerStart + openBrace;
        const line = text.slice(0, absPos).split('\n').length; // 1-based
        hits.push({ line, selector, declCount: decls.length, violations });
      }
    }
  }
  return hits;
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`);
  process.exit(1);
}

const invokedAsMain = typeof process.argv[1] === 'string'
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedAsMain) {
  const files = [];
  walkCss(SRC, files);
  const hits = new Set();
  const violationsByFile = new Map();
  for (const f of files) {
    let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
    const scanned = stripComments(raw);
    const rulehits = scanForVariantViolations(scanned);
    if (rulehits.length === 0) continue;
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    violationsByFile.set(rel, rulehits);
    for (const h of rulehits) hits.add(`${rel}:${h.line}`);
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-24 · pre-existing variant-block rule violations (bootstrap = DR-11/DR-39 red map · DS-4 collapse target)', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 fixes`);
  }
  if (newHits.length > 0) {
    console.error(`\n${TAG} FAIL · ${newHits.length} new variant-block violation(s):`);
    for (const h of newHits) {
      const idx = h.lastIndexOf(':');
      const rel = h.slice(0, idx);
      const line = Number(h.slice(idx + 1));
      const vs = violationsByFile.get(rel) || [];
      const v = vs.find((x) => x.line === line);
      if (v) {
        const summary = v.violations.map((x) =>
          x.kind + (x.sample ? `=${x.sample}` : '') + (x.extra ? `(${x.extra})` : '') + (x.prop ? `@${x.prop}` : '')
        ).join(', ');
        console.error(`  · ${h}  ${v.selector}  [${summary}]`);
      } else {
        console.error(`  · ${h}`);
      }
    }
    console.error(`
${TAG} DR-11 + DR-39: variant blocks declare AT MOST 2 palette pointers, NEVER raw colors.
States (hover / active / focus) are derived via color-mix from the two pointers, not
enumerated. Palette-family variation flows through the --p-* bridge.

Fix pattern:
  :where(.lp-btn--<variant>) { --btn-bg: var(--p-<slot>); --btn-fg: var(--p-<slot-fg>); }

Do NOT: literal hex/rgb/named colors in a variant rule; extra structural declarations
(height / padding / border) — those belong to the size class or component class.
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} .css file · 0 new · ${baseline.size} baseline`);
  process.exit(0);
}
