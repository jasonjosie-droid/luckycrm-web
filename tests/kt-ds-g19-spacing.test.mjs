#!/usr/bin/env node
// kt-ds-g19-spacing · K-DS-GUARD (NGƯỠNG) · G-19
//
// SOURCE: §DS-3 BỔ SUNG G-19 · L1-SPEC §1.6 (--sp-* 12-nấc + --sp-2b β D340
//        added 6px) · K-DS_PLAN §9.1 DR-04 (LKCRM-measured spacing scale) ·
//        K-DS_EXECUTOR "Phán ca 9 · LÔ 0-S" guard sequence · #10 of the L1/L2
//        set (last before rebase onto DS-2 lô 5 · G-19c after that).
//
// LUẬT (G-19): every padding/margin/gap literal whose px value is not in the
// --sp-* token scale is forbidden. Scale (13 values including β D340):
//   --sp-0  0     --sp-1  2px   --sp-2  4px   --sp-2b 6px  (β D340)
//   --sp-3  8px   --sp-4  12px  --sp-5  16px  --sp-6  20px
//   --sp-7  24px  --sp-8  32px  --sp-9  40px  --sp-10 48px
//
// Shapes scanned (survey cats 1p-spacing-{arbitrary,css,inline} · 1072 rows):
//   · Tailwind arbitrary  (p|m|gap|space)[axis]-[Npx]
//                         p, px, py, pt, pr, pb, pl · m, mx, my, mt, mr, mb, ml
//                         gap, gap-x, gap-y · space-x, space-y
//   · Inline React        padding | margin | gap  (camelCase axis variants:
//                         paddingTop, marginLeft, rowGap, columnGap, etc.)
//   · CSS decl            padding | margin | gap  (kebab variants:
//                         padding-top, margin-left, row-gap, column-gap, etc.)
//
// Tailwind NAMED spacing classes (p-4, gap-2 etc.) are intentionally OUT of
// scope for this guard — the K-DS_PLAN survey cat list has NO
// `1p-spacing-class`; DS-4 sweep will migrate named classes to bridged
// prefixed forms (p-sp-4) if needed. If a future MASTER ruling adds named
// coverage, extend via the same bridge-first pattern as G-16/G-16c FIX-1.
//
// Ⓜ RED→GREEN (pure fn `extractSpacingOffScale`):
//   RED   · Tailwind arb  p-[7px]                    → hits=1 [{value:'7'}]
//   GREEN · replace with  p-[8px]                     → hits=0 []
//   RED   · Tailwind arb  gap-x-[14px]                → hits=1
//   GREEN · replace with  gap-x-[16px]                → hits=0
//   RED   · Inline React  paddingTop: 10              → hits=1 (10px)
//   GREEN · replace with  paddingTop: 12              → hits=0
//   RED   · CSS decl      margin-left: 14px           → hits=1
//   GREEN · replace with  margin-left: 16px           → hits=0
//   NON-HIT               padding: 0                   → hits=0 (0 in scale)
//   NON-HIT               p-4 (Tailwind named)         → hits=0 (out of scope)
//
// Bootstrap baseline: every off-scale padding/margin/gap literal currently
// in src. That IS the DS-4 red map (219 off-grid lượt per DS-1 §1.1).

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
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g19-spacing.txt');
const TAG = '[kt-ds-g19-spacing · G-19]';

const FALLBACK_SCALE_PX = new Set([0, 2, 4, 6, 8, 12, 16, 20, 24, 32, 40, 48]);
function loadSpacingScale() {
  const globalsPath = join(SRC, 'app', 'globals.css');
  try {
    const raw = readFileSync(globalsPath, 'utf8');
    const scale = new Set();
    // --sp-<name>: 0 | Npx  (skip inheritance overrides · first occurrence wins)
    const rx = /--sp-[a-z0-9]+\s*:\s*(0|\d+(?:\.\d+)?px)/gi;
    const seen = new Set();
    let m;
    while ((m = rx.exec(raw)) !== null) {
      const key = m[0].split(':')[0].trim();
      if (seen.has(key)) continue;
      seen.add(key);
      const v = m[1] === '0' ? 0 : Number(m[1].replace(/px$/, ''));
      scale.add(v);
    }
    if (scale.size === 0) return FALLBACK_SCALE_PX;
    return scale;
  } catch { return FALLBACK_SCALE_PX; }
}

// Reads the bridged spacing KEYS from tailwind.config.ts extend.spacing.
// Any Tailwind named class `p-<key>` / `m-<key>` / `gap-<key>` / etc. where
// <key> is bridged (sp-0..sp-10, sp-2b, ctl-xs..lg, sel-sm..md, size-unit)
// points at var(--sp-*|--ctl-*|--sel-*) and is ON-scale by construction
// (MASTER phán ca 10 · báo cáo #5 FIX-1 · same class as #3 G-16/G-16c hole).
const FALLBACK_TW_SPACING_KEYS = new Set([
  'sp-0','sp-1','sp-2','sp-2b','sp-3','sp-4','sp-5','sp-6','sp-7','sp-8','sp-9','sp-10',
  'ctl-xs','ctl-sm','ctl-md','ctl-lg','sel-sm','sel-md','size-unit',
]);
function loadTailwindSpacingBridge() {
  const cfgPath = join(ROOT, 'tailwind.config.ts');
  try {
    const raw = readFileSync(cfgPath, 'utf8');
    const start = raw.search(/\bspacing\s*:\s*\{/);
    if (start < 0) return FALLBACK_TW_SPACING_KEYS;
    const bodyStart = raw.indexOf('{', start) + 1;
    let depth = 1, i = bodyStart;
    while (i < raw.length && depth > 0) {
      const ch = raw[i];
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      i++;
    }
    const body = raw.slice(bodyStart, i - 1);
    const keys = new Set();
    const rxKey = /['"]([^'"]+)['"]\s*:/g;
    let m;
    while ((m = rxKey.exec(body)) !== null) keys.add(m[1]);
    return keys.size > 0 ? keys : FALLBACK_TW_SPACING_KEYS;
  } catch { return FALLBACK_TW_SPACING_KEYS; }
}

// Tailwind default spacing key → px value. The convention is `n × 4`, with
// the `px` special case = 1, `0.5` = 2, `1.5` = 6, etc. Half-steps continue
// through 3.5 (14px). Standard integer steps go up to 96 (384px).
// Any key here NOT in the bridge is compared against the token scale.
function tailwindDefaultSpacingPx(key) {
  if (key === '0') return 0;
  if (key === 'px') return 1;
  const n = Number(key);
  if (!Number.isFinite(n)) return null;
  return n * 4;
}

// Pure fn: return Array<{ index, match, value }> for every off-scale spacing
// literal in `text`. Matches four shapes: Tailwind arbitrary p/m/gap/space
// utilities, Tailwind NAMED classes (FIX-1 · MASTER phán ca 10 · báo cáo #5),
// inline React style (camelCase padding/margin/gap variants), CSS declarations
// (kebab padding/margin/gap variants). `padding: 0` and `margin: 0` are
// allowed (0 is in the scale). `bridgeKeys` defaults to the current spacing
// bridge KEYS read from tailwind.config.ts.
export function extractSpacingOffScale(text, scale, bridgeKeys) {
  const s = scale || loadSpacingScale();
  const bk = bridgeKeys || loadTailwindSpacingBridge();
  const out = [];
  // Tailwind arbitrary: (p|m|gap|space) + optional axis + -[Npx]
  //   padding : p, px, py, pt, pr, pb, pl
  //   margin  : m, mx, my, mt, mr, mb, ml
  //   gap     : gap, gap-x, gap-y
  //   space   : space-x, space-y
  const rxTwArb = /(?:^|[^\w-])-?(p[trblxy]?|m[trblxy]?|gap(?:-[xy])?|space-[xy])-\[(-?\d+(?:\.\d+)?)px\]/g;
  let m;
  while ((m = rxTwArb.exec(text)) !== null) {
    const v = Number(m[2]);
    if (!s.has(Math.abs(v))) out.push({ index: m.index, match: m[0], value: m[2] });
  }
  // Tailwind NAMED spacing: (prefix)-(name)  where name is either a bridged
  // key (ON-scale) or a Tailwind default numeric (converted via n×4 rule).
  // Leading `-` allowed (negative margins e.g. -mt-4). Names with dashes
  // (sp-2b, ctl-md, size-unit) require the extended pattern.
  //   Match tail must be a NON-word-non-hyphen boundary (or EOL) so
  //   `p-4-red` doesn't match `p-4`.
  const rxTwNamed = /(?:^|[^\w-])-?(p[trblxy]?|m[trblxy]?|gap(?:-[xy])?|space-[xy])-([a-z0-9]+(?:\.[0-9]+)?(?:-[a-z0-9]+(?:\.[0-9]+)?)*)(?![\w.-])/g;
  while ((m = rxTwNamed.exec(text)) !== null) {
    const rawKey = m[2];
    // Skip if the arbitrary form (matched above): would have `[` after prefix
    if (text[m.index + m[0].length] === '[') continue;
    if (bk.has(rawKey)) continue;                                // bridged ⇒ ON
    const px = tailwindDefaultSpacingPx(rawKey);
    if (px == null) continue;                                    // not a numeric name (skip: e.g. 'auto' handled below)
    if (!s.has(Math.abs(px))) {
      out.push({ index: m.index, match: m[0], value: `${px}` });
    }
  }
  // Inline React style: {padding|margin|gap}[Axis]?: N | 'Npx' | 0
  //   Handles paddingTop, marginLeft, rowGap, columnGap, gap, etc.
  //   `padding: 0` is allowed. Named string values (e.g. `padding: 'auto'`)
  //   don't match the numeric pattern.
  const rxInline = /\b(padding|margin|gap|rowGap|columnGap)(?:[A-Z][a-zA-Z]*)?\s*:\s*['"`]?(0|-?\d+(?:\.\d+)?(?:px)?)['"`]?/g;
  while ((m = rxInline.exec(text)) !== null) {
    const raw = m[2];
    const v = raw === '0' ? 0 : Number(raw.replace(/px$/, ''));
    if (!Number.isFinite(v) || !s.has(Math.abs(v))) {
      out.push({ index: m.index, match: m[0], value: raw });
    }
  }
  // CSS declaration: {padding|margin|gap}[-axis]?: N | Npx | 0
  //   Handles padding-top, margin-left, row-gap, column-gap, gap, etc.
  const rxCss = /\b(padding|margin|gap|row-gap|column-gap)(?:-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end|x|y))?\s*:\s*(0|-?\d+(?:\.\d+)?(?:px)?)/gi;
  while ((m = rxCss.exec(text)) !== null) {
    const raw = m[2];
    const v = raw === '0' ? 0 : Number(raw.replace(/px$/, ''));
    if (!Number.isFinite(v) || !s.has(Math.abs(v))) {
      out.push({ index: m.index, match: m[0], value: raw });
    }
  }
  return out;
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`);
  process.exit(1);
}

const invokedAsMain = typeof process.argv[1] === 'string'
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedAsMain) {
  const scale = loadSpacingScale();
  const bridgeKeys = loadTailwindSpacingBridge();
  const files = [];
  const EXTS = new Set(['.tsx', '.ts', '.css']);
  (function walk(dir) {
    let entries; try { entries = readdirSync(dir); } catch { return; }
    for (const name of entries) {
      const p = join(dir, name);
      let st; try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) walk(p);
      else if (EXTS.has(extname(name).toLowerCase())) files.push(p);
    }
  })(SRC);

  const hits = new Set();
  for (const f of files) {
    let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
    const scanned = stripComments(raw);
    const lines = scanned.split('\n');
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    for (let i = 0; i < lines.length; i++) {
      const violations = extractSpacingOffScale(lines[i], scale, bridgeKeys);
      if (violations.length > 0) hits.add(`${rel}:${i + 1}`);
    }
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-19 · pre-existing off-scale padding/margin/gap literals in .tsx/.ts/.css (bootstrap = DS-4 red map · DR-04 LKCRM-measured scale + β D340 --sp-2b:6px)', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 fixes`);
  }
  if (newHits.length > 0) {
    const scaleList = [...scale].sort((a, b) => a - b).map(v => v === 0 ? '0' : `${v}px`).join(', ');
    console.error(`\n${TAG} FAIL · ${newHits.length} new off-scale spacing literal(s) outside baseline (scanned ${files.length} file):`);
    for (const h of newHits.slice(0, 40)) console.error(`  · ${h}`);
    if (newHits.length > 40) console.error(`  … and ${newHits.length - 40} more`);
    console.error(`
${TAG} L1-SPEC §1.6 · DR-04 (LKCRM-measured) + β D340 (--sp-2b:6px added for 90 dispersed W1 SURVEY hits): spacing scale is EXACTLY 13 values: ${scaleList}.
Fix: in .tsx use the L3 class carrying the token · in .css use \`padding: var(--sp-<step>);\` · in Tailwind pin to a bridged prefixed name (p-sp-4 → 12px) or an in-scale arbitrary.
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} file · 0 new off-scale spacing · ${baseline.size} baseline`);
  process.exit(0);
}
