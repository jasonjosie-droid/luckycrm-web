#!/usr/bin/env node
// kt-ds-g23-radius · K-DS-GUARD (NGƯỠNG) · G-23
//
// SOURCE: §DS-3 BỔ SUNG G-23 · L1-SPEC §1.7 (--radius-* 5 vai token + seed
//        --radius: 6px) · K-DS_PLAN §9.1 DR-02 (Ant/daisyUI radius by role)
//        + DR-45 (shadcn algorithmic radius from seed) · UI_LAW §1.3 S-11
//        (🟥 rounded-xl/2xl/3xl CẤM) · K-DS_EXECUTOR "Phán ca 9 · LÔ 0-S"
//        guard sequence · last of the L1/L2 set before the DS-2 lô 5 rebase.
//
// LUẬT (G-23): every border-radius literal whose px value is not in the
// --radius-* token scale is forbidden. Scale (5 values):
//   --radius-flat      0        table · segmented inner edge
//   --radius-selector  4px      checkbox · chip · badge · tag
//   --radius-field     6px      button · input · select · tab (= seed)
//   --radius-box       8px      card · modal · panel · alert
//   --radius-pill      999px    avatar · dot · status pill
//
// Shapes scanned (bridge-first for named classes · matches G-16/G-16c FIX-1
// pattern):
//   · Tailwind arbitrary  rounded-[Npx] / rounded-<corner>-[Npx]
//   · Tailwind NAMED      rounded-<name> · bridged (radius/selector/field/box/
//                         pill/flat) = ON-scale by construction (var(--radius-*));
//                         non-bridged default numeric names (none=0/sm=2/DEFAULT=4/
//                         md=6/lg=8/xl=12/2xl=16/3xl=24/full=9999) compared to scale
//                         S-11 has been explicit: rounded-xl/2xl/3xl are forbidden.
//   · Inline React        borderRadius: N | borderTopLeftRadius: N (camelCase)
//   · CSS decl            border-radius: N | border-top-left-radius: N (kebab)
//
// Tailwind's `rounded-full` maps to 9999px which is functionally the pill token
// (999px) — treated as ON-scale for the same reason bridged names are (both
// achieve pill shape); the 10× difference is a Tailwind convention and does
// not change visual outcome. Explicit `border-radius: 9999px` in CSS is
// also treated as ON-scale.
//
// Control-height (`chiều cao điều khiển` in the spec table) is INTENTIONALLY
// out of scope for G-23 — height values can appear as any numeric `height:`
// declaration and cannot be reliably distinguished from non-control heights
// via static scan. If MASTER rules a separate control-height guard is needed
// (G-23b?), it would key on inline `height` set on button/input elements at
// the AST level, not this file.
//
// Ⓜ RED→GREEN (pure fn `extractRadiusOffScale`):
//   RED   · Tailwind arb  rounded-[10px]                → hits=1 [{value:'10'}]
//   GREEN · replace with  rounded-[8px]                  → hits=0 []
//   RED   · Tailwind name rounded-xl                     → hits=1 [{value:'12'}] (S-11)
//   RED   · Tailwind name rounded-2xl                    → hits=1 [{value:'16'}] (S-11)
//   GREEN · Tailwind name rounded (bridged? no; default=4=in scale) → hits=0
//   GREEN · Tailwind name rounded-md (default=6=in scale)           → hits=0
//   GREEN · Tailwind name rounded-lg (default=8=in scale)           → hits=0
//   GREEN · Tailwind bridged rounded-box                            → hits=0
//   GREEN · Tailwind bridged rounded-pill                           → hits=0
//   RED   · Inline JS     borderRadius: 10                → hits=1
//   GREEN · replace with  borderRadius: 8                  → hits=0
//   RED   · CSS decl      border-radius: 10px              → hits=1
//   GREEN · replace with  border-radius: 8px               → hits=0
//   GREEN · rounded-full (9999 ≈ pill)                     → hits=0
//   GREEN · border-radius: 9999px                          → hits=0
//
// Bootstrap baseline: every off-scale radius literal in src. That IS the
// DS-4 red map (S-11 predates this guard so significant historical debt).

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
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g23-radius.txt');
const TAG = '[kt-ds-g23-radius · G-23]';

// Tailwind v3 default border-radius values (px). Only checked when a name
// is present here but absent from the bridge. `full` treated as pill (999)
// via a normalization pass — both create the same visual outcome.
const TAILWIND_DEFAULT_RADIUS_PX = Object.freeze({
  'none': 0, 'sm': 2, 'DEFAULT': 4, 'md': 6, 'lg': 8,
  'xl': 12, '2xl': 16, '3xl': 24, 'full': 999,
});
// A `rounded` class with no suffix uses the DEFAULT value; treat `rounded`
// as a synonym of `DEFAULT` when looking up TAILWIND_DEFAULT_RADIUS_PX.
const ROUNDED_BARE_KEY = 'DEFAULT';

const FALLBACK_SCALE_PX = new Set([0, 4, 6, 8, 999]);
function loadRadiusScale() {
  const globalsPath = join(SRC, 'app', 'globals.css');
  try {
    const raw = readFileSync(globalsPath, 'utf8');
    const scale = new Set();
    // --radius-<name>: <val>  where val is either `0`, `Npx`, or a calc()
    // referencing --radius (seed) with a multiplier. Parse both forms.
    // Also grab the seed `--radius: Npx;` when present.
    let seedPx = null;
    const rxSeed = /--radius\s*:\s*(\d+(?:\.\d+)?)px\s*;/gi;
    let m;
    while ((m = rxSeed.exec(raw)) !== null) { if (seedPx == null) seedPx = Number(m[1]); }
    const rxDirect = /--radius-[a-z0-9-]+\s*:\s*(?:(0)|(\d+(?:\.\d+)?)px|calc\(\s*var\(\s*--radius\s*\)\s*\*\s*(\d+(?:\.\d+)?)\s*\)|var\(\s*--radius\s*\))\s*;/gi;
    while ((m = rxDirect.exec(raw)) !== null) {
      if (m[1] === '0') scale.add(0);
      else if (m[2] != null) scale.add(Number(m[2]));
      else if (m[3] != null && seedPx != null) {
        // Round calc results to the nearest integer px — the multipliers in
        // globals.css (0.667 · 1.333) are intent-authored to reach 4px · 8px
        // exactly (the comments say so); tolerate the floating-point drift.
        scale.add(Math.round(Number(m[3]) * seedPx));
      } else if (seedPx != null) {
        // Bare `var(--radius)` form (e.g. --radius-field) resolves to seed.
        scale.add(seedPx);
      }
    }
    if (seedPx != null) scale.add(seedPx); // seed itself is a valid value (via --radius-field)
    if (scale.size === 0) return FALLBACK_SCALE_PX;
    return scale;
  } catch { return FALLBACK_SCALE_PX; }
}

// Reads the bridged borderRadius KEYS from tailwind.config.ts. Any Tailwind
// named class `rounded-<key>` whose <key> is bridged points at var(--radius-*)
// and is ON-scale by construction.
const FALLBACK_TW_RADIUS_KEYS = new Set(['radius', 'selector', 'field', 'box', 'pill', 'flat']);
function loadTailwindRadiusBridge() {
  const cfgPath = join(ROOT, 'tailwind.config.ts');
  try {
    const raw = readFileSync(cfgPath, 'utf8');
    const start = raw.search(/\bborderRadius\s*:\s*\{/);
    if (start < 0) return FALLBACK_TW_RADIUS_KEYS;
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
    return keys.size > 0 ? keys : FALLBACK_TW_RADIUS_KEYS;
  } catch { return FALLBACK_TW_RADIUS_KEYS; }
}

// Treat 9999 as pill-equivalent (matches Tailwind's `rounded-full` px value
// and any manual `9999px` used for the same intent).
function isPillLike(v, scale) {
  if (scale.has(v)) return true;
  if (scale.has(999) && v >= 999) return true;
  return false;
}

// Pure fn: return Array<{ index, match, value }> for every off-scale radius
// literal. Four shapes.
export function extractRadiusOffScale(text, scale, bridgeKeys) {
  const s = scale || loadRadiusScale();
  const bk = bridgeKeys || loadTailwindRadiusBridge();
  const out = [];
  // Tailwind arbitrary: rounded-[Npx] / rounded-<corner>-[Npx]
  //   corners: t, r, b, l, tl, tr, bl, br, s, e, ss, se, es, ee
  const rxTwArb = /(?:^|[^\w-])rounded(?:-(?:t|r|b|l|tl|tr|bl|br|s|e|ss|se|es|ee))?-\[(\d+(?:\.\d+)?)px\]/g;
  let m;
  while ((m = rxTwArb.exec(text)) !== null) {
    const v = Number(m[1]);
    if (!isPillLike(v, s)) out.push({ index: m.index, match: m[0], value: m[1] });
  }
  // Tailwind NAMED: rounded-<name>. Bridged ⇒ ON. Non-bridged default ⇒ check.
  // Also match bare `rounded` (no suffix) as the DEFAULT.
  const rxTwNamed = /(?:^|[^\w-])rounded(?:-([a-z0-9]+))?(?![\w-])/gi;
  while ((m = rxTwNamed.exec(text)) !== null) {
    // Skip if this is the arbitrary form (matched above already · check
    // the tail: `rounded-[...]` would have a `[` right after the name).
    if (text[m.index + m[0].length] === '[') continue;
    // Skip corner-arbitrary matches: `rounded-t` immediately followed by `[`
    // is `rounded-t-[N]` (already caught). rxTwNamed's `[\w-]` boundary
    // handles most cases; the `[` check above catches the arbitrary form.
    const raw = m[1] || ROUNDED_BARE_KEY;
    // Corner-only classes (rounded-t / rounded-l without a size) resolve to
    // DEFAULT — the same as bare `rounded`.
    const isCornerOnly = ['t','r','b','l','tl','tr','bl','br','s','e','ss','se','es','ee'].includes(raw);
    const key = isCornerOnly ? ROUNDED_BARE_KEY : raw;
    if (bk.has(key)) continue;                            // bridged
    if (!(key in TAILWIND_DEFAULT_RADIUS_PX)) continue;   // not a known name
    const v = TAILWIND_DEFAULT_RADIUS_PX[key];
    if (!isPillLike(v, s)) out.push({ index: m.index, match: m[0], value: String(v) });
  }
  // Inline React style: borderRadius | borderTopLeftRadius etc.
  // MASTER phán ca 10 · báo cáo #5 FIX-1: only `%` and ≥999px count as pill;
  // em/rem/vh/vw are OFF-scale (were previously silently exempted — a silent
  // exemption violates R8/D329 which require an EXEMPTIONS entry with verify()).
  // src has 0 em/rem radius literals today, so this tightens now at zero cost.
  const rxInline = /\bborder(?:Top(?:Left|Right)?|Bottom(?:Left|Right)?)?Radius\s*:\s*['"`]?(-?\d+(?:\.\d+)?)(px|%|em|rem|vh|vw)?['"`]?/g;
  while ((m = rxInline.exec(text)) !== null) {
    const raw = m[1];
    const unit = m[2] || 'px'; // React inline numeric → px
    if (unit === '%') continue; // percentage = pill/circle intent, ON
    if (unit !== 'px') { // em/rem/vh/vw are raw values ⇒ OFF-scale
      out.push({ index: m.index, match: m[0], value: raw + unit });
      continue;
    }
    const v = raw === '0' ? 0 : Number(raw);
    if (!Number.isFinite(v) || !isPillLike(Math.abs(v), s)) {
      out.push({ index: m.index, match: m[0], value: raw + (m[2] || '') });
    }
  }
  // CSS declaration: border-radius | border-top-left-radius etc.
  const rxCss = /\bborder(?:-(?:top|bottom)(?:-(?:left|right))?)?-radius\s*:\s*(-?\d+(?:\.\d+)?)(px|%|em|rem|vh|vw)?/gi;
  while ((m = rxCss.exec(text)) !== null) {
    const raw = m[1];
    const unit = m[2] || 'px';
    if (unit === '%') continue;
    if (unit !== 'px') {
      out.push({ index: m.index, match: m[0], value: raw + unit });
      continue;
    }
    const v = raw === '0' ? 0 : Number(raw);
    if (!Number.isFinite(v) || !isPillLike(Math.abs(v), s)) {
      out.push({ index: m.index, match: m[0], value: raw + (m[2] || '') });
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
  const scale = loadRadiusScale();
  const bridgeKeys = loadTailwindRadiusBridge();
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
      const violations = extractRadiusOffScale(lines[i], scale, bridgeKeys);
      if (violations.length > 0) hits.add(`${rel}:${i + 1}`);
    }
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-23 · pre-existing off-scale border-radius literals in .tsx/.ts/.css (bootstrap = DS-4 red map · S-11 explicit rounded-xl/2xl/3xl ban)', { rootDir: ROOT });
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
    console.error(`\n${TAG} FAIL · ${newHits.length} new off-scale radius literal(s) outside baseline (scanned ${files.length} file):`);
    for (const h of newHits.slice(0, 40)) console.error(`  · ${h}`);
    if (newHits.length > 40) console.error(`  … and ${newHits.length - 40} more`);
    console.error(`
${TAG} L1-SPEC §1.7 · DR-02 (Ant/daisyUI role radius) + DR-45 (shadcn algorithmic): radius scale is EXACTLY 5 values: ${scaleList}.
  --radius-flat      0        table · segmented inner edge
  --radius-selector  4px      checkbox · chip · badge · tag
  --radius-field     6px      button · input · select · tab (= seed)
  --radius-box       8px      card · modal · panel · alert
  --radius-pill      999px    avatar · dot · status pill (9999 ≡ pill)
Fix: in .tsx use the L3 class carrying the role token (rounded-field/box/etc.) · in .css use \`border-radius: var(--radius-<role>);\` · S-11 has been explicit: rounded-xl/2xl/3xl are forbidden — use the box role instead.
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} file · 0 new off-scale radius · ${baseline.size} baseline`);
  process.exit(0);
}
