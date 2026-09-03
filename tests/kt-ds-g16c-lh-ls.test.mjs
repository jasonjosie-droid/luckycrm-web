#!/usr/bin/env node
// kt-ds-g16c-lh-ls · K-DS-GUARD (NGƯỠNG) · G-16c
//
// SOURCE: §DS-3 BỔ SUNG G-16c · L1-SPEC §1.5b (--lh-* 3-value scale · --ls-*
//        3-value scale) · K-DS_PLAN §9.1d DR-61 (line-height 3 nấc) + DR-62
//        (letter-spacing 3 nấc) · K-DS_EXECUTOR "Phán ca 9 · LÔ 0-S" guard
//        sequence · #7 of 10.
//
// LUẬT (G-16c): every line-height and letter-spacing declaration whose value
// is not in the --lh-* / --ls-* token scale is forbidden.
//   --lh-tight    1.25    numbers · headings · table cells
//   --lh-normal   1.45    body
//   --lh-relaxed  1.6     long paragraphs · descriptions
//   --ls-tight   -0.01em  large numbers · headings
//   --ls-normal   0       (or 0em) default
//   --ls-wide     0.04em  ALL-CAPS labels (66 lượt tracking-wide land here)
//
// Shapes scanned (matching G-16's arbitrary-Tailwind + inline + CSS pattern):
//   · Tailwind arbitrary  leading-[X]   / tracking-[X]
//   · Inline React style  lineHeight: N | letterSpacing: 'Nem' / N
//   · CSS declaration     line-height: N | letter-spacing: Nem
// Tailwind NAMED classes (leading-none / leading-normal / tracking-wide etc.)
// are intentionally NOT matched — that is a separate sweep (aligns with G-16's
// arbitrary-only scope). DS-4 sweep migrates named classes to L3 wrappers.
//
// Unit handling:
//   · line-height  : compare NUMERIC (unitless). Values with px/rem/em units
//                    that don't reduce to a scale multiplier are OFF (a
//                    conservative catch — DS-4 replaces with --lh-* var).
//   · letter-spacing: compare in em. Values with px/rem/other units are OFF.
//                    `0` == `0em` (both allowed).
//
// Ⓜ RED→GREEN (fixture-driven via pure fn `extractLhLsOffScale`):
//   RED   · Tailwind    leading-[1.7]     → returns [{kind:'lh', value:'1.7'}]
//   GREEN · replace with leading-[1.6]    → returns []
//   RED   · Inline      lineHeight: 1.7   → returns [{kind:'lh', value:'1.7'}]
//   GREEN · replace with lineHeight: 1.45 → returns []
//   RED   · CSS         letter-spacing: 0.05em → returns [{kind:'ls', value:'0.05em'}]
//   GREEN · replace with letter-spacing: 0.04em → returns []
//
// Bootstrap baseline: whatever off-scale line-height/letter-spacing sites
// currently exist in src/**/*.{tsx,ts,css}. That IS the DS-4 red map.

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
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g16c-lh-ls.txt');
const TAG = '[kt-ds-g16c-lh-ls · G-16c]';

const FALLBACK_LH = new Set([1.25, 1.45, 1.6]);
const FALLBACK_LS = new Set(['-0.01em', '0em', '0']); // 0 and 0em both allowed
function loadScales() {
  const globalsPath = join(SRC, 'app', 'globals.css');
  const lh = new Set();
  const ls = new Set();
  try {
    const raw = readFileSync(globalsPath, 'utf8');
    // --lh-* : number
    const rxLh = /--lh-[a-z0-9-]+\s*:\s*(-?\d+(?:\.\d+)?)\s*;/gi;
    let m;
    while ((m = rxLh.exec(raw)) !== null) lh.add(Number(m[1]));
    // --ls-* : em or 0
    const rxLs = /--ls-[a-z0-9-]+\s*:\s*(-?\d+(?:\.\d+)?(?:em)?)\s*;/gi;
    while ((m = rxLs.exec(raw)) !== null) {
      const v = m[1];
      if (/em$/.test(v)) ls.add(v);
      else if (Number(v) === 0) { ls.add('0'); ls.add('0em'); }
      else ls.add(v);
    }
  } catch { /* fall through */ }
  return {
    lh: lh.size > 0 ? lh : FALLBACK_LH,
    ls: ls.size > 0 ? ls : FALLBACK_LS,
  };
}

// Reads the bridged lineHeight and letterSpacing KEYS from tailwind.config.ts.
// Any Tailwind named class whose <key> is bridged points at var(--lh-*) /
// var(--ls-*) and is ON-scale by construction (MASTER phán ca 10 · báo cáo #3
// FIX-1). Falls back to the R7 default extend key sets if unreadable.
const FALLBACK_TW_LH_KEYS = new Set(['tight', 'normal', 'relaxed']);
const FALLBACK_TW_LS_KEYS = new Set(['tight', 'normal', 'wide']);
function loadTailwindBridge() {
  const cfgPath = join(ROOT, 'tailwind.config.ts');
  const bridge = { lh: new Set(), ls: new Set() };
  const readObj = (raw, key) => {
    const start = raw.search(new RegExp(`\\b${key}\\s*:\\s*\\{`));
    if (start < 0) return new Set();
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
    return keys;
  };
  try {
    const raw = readFileSync(cfgPath, 'utf8');
    bridge.lh = readObj(raw, 'lineHeight');
    bridge.ls = readObj(raw, 'letterSpacing');
  } catch {}
  if (bridge.lh.size === 0) bridge.lh = FALLBACK_TW_LH_KEYS;
  if (bridge.ls.size === 0) bridge.ls = FALLBACK_TW_LS_KEYS;
  return bridge;
}

// Tailwind v3 default value maps for named classes NOT in the bridge. Only
// checked when a class name is present in these maps but absent from the
// bridge — then compared to the token scale like any other shape.
// lineHeight numeric values 'none/tight/…/loose' are unitless multipliers;
// numeric-name keys ('3'..'10') expand to rem values that convert to unitless
// only via a fixed body-size, so those are conservative-OFF (not equal to a
// unitless scale value); mark them as off-scale with the rem representation.
const TAILWIND_DEFAULT_LH = Object.freeze({
  'none':     { unit: 'unitless', value: 1 },
  'tight':    { unit: 'unitless', value: 1.25 },
  'snug':     { unit: 'unitless', value: 1.375 },
  'normal':   { unit: 'unitless', value: 1.5 },
  'relaxed':  { unit: 'unitless', value: 1.625 },
  'loose':    { unit: 'unitless', value: 2 },
  '3':        { unit: 'rem', value: 0.75 },
  '4':        { unit: 'rem', value: 1 },
  '5':        { unit: 'rem', value: 1.25 },
  '6':        { unit: 'rem', value: 1.5 },
  '7':        { unit: 'rem', value: 1.75 },
  '8':        { unit: 'rem', value: 2 },
  '9':        { unit: 'rem', value: 2.25 },
  '10':       { unit: 'rem', value: 2.5 },
});
// letterSpacing default values are all em-suffixed.
const TAILWIND_DEFAULT_LS = Object.freeze({
  'tighter':  '-0.05em',
  'tight':    '-0.025em',
  'normal':   '0em',
  'wide':     '0.025em',
  'wider':    '0.05em',
  'widest':   '0.1em',
});

// Canonicalize an ls value string: strip whitespace, lowercase, `0` → `0em`
// so scale membership is unit-consistent.
function normLs(v) {
  const s = String(v).replace(/\s+/g, '').toLowerCase();
  if (s === '0') return '0em';
  return s;
}

// Pure fn: given a text (line or fragment), return
//   Array<{ index, match, kind: 'lh'|'ls', value }>
// for every line-height/letter-spacing literal whose value is NOT in scale.
// `bridge` defaults to the Tailwind extend key sets loaded from
// tailwind.config.ts (MASTER phán ca 10 · báo cáo #3 FIX-1).
export function extractLhLsOffScale(text, scales, bridge) {
  const sc = scales || loadScales();
  const br = bridge || loadTailwindBridge();
  // Rebuild ls scale as normalized set for compare
  const lsScale = new Set([...sc.ls].map(normLs));
  const out = [];
  // Tailwind arbitrary line-height: leading-[X] where X is number or Xpx/em/rem
  const rxLhTw = /(?:^|[^\w-])leading-\[([^\]]+)\]/g;
  let m;
  while ((m = rxLhTw.exec(text)) !== null) {
    const v = m[1].trim();
    const num = Number(v);
    if (Number.isFinite(num)) {
      if (!sc.lh.has(num)) out.push({ index: m.index, match: m[0], kind: 'lh', value: v });
    } else {
      out.push({ index: m.index, match: m[0], kind: 'lh', value: v }); // has unit → OFF
    }
  }
  // Tailwind NAMED line-height: leading-<name>. Names in the bridge are ON-scale
  // by construction; names NOT in the bridge but present in Tailwind defaults
  // are compared to the token scale. Unknown names skipped.
  const rxLhTwNamed = /(?:^|[^\w-])leading-([a-z0-9]+)(?![\w-])/gi;
  while ((m = rxLhTwNamed.exec(text)) !== null) {
    const key = m[1].toLowerCase();
    if (br.lh.has(key)) continue;                            // bridged ⇒ on-scale
    if (!(key in TAILWIND_DEFAULT_LH)) continue;             // not a known lh name
    const def = TAILWIND_DEFAULT_LH[key];
    const isMatch = def.unit === 'unitless' && sc.lh.has(def.value);
    if (!isMatch) {
      const shown = def.unit === 'rem' ? `${def.value}rem` : String(def.value);
      out.push({ index: m.index, match: m[0], kind: 'lh', value: shown });
    }
  }
  // Tailwind arbitrary letter-spacing: tracking-[Xem] / tracking-[N]
  const rxLsTw = /(?:^|[^\w-])tracking-\[([^\]]+)\]/g;
  while ((m = rxLsTw.exec(text)) !== null) {
    const v = m[1].trim();
    if (!lsScale.has(normLs(v))) out.push({ index: m.index, match: m[0], kind: 'ls', value: v });
  }
  // Tailwind NAMED letter-spacing: tracking-<name>. Bridge-first, then default.
  const rxLsTwNamed = /(?:^|[^\w-])tracking-([a-z]+)(?![\w-])/gi;
  while ((m = rxLsTwNamed.exec(text)) !== null) {
    const key = m[1].toLowerCase();
    if (br.ls.has(key)) continue;                            // bridged ⇒ on-scale
    if (!(key in TAILWIND_DEFAULT_LS)) continue;             // not a known ls name
    const def = TAILWIND_DEFAULT_LS[key];
    if (!lsScale.has(normLs(def))) {
      out.push({ index: m.index, match: m[0], kind: 'ls', value: def });
    }
  }
  // Inline React style: lineHeight: N | lineHeight: 'Npx' | lineHeight: "N"
  const rxLhInline = /\blineHeight\s*:\s*['"`]?(-?\d+(?:\.\d+)?(?:px|em|rem|%)?)['"`]?/g;
  while ((m = rxLhInline.exec(text)) !== null) {
    const v = m[1].trim();
    const num = Number(v);
    if (Number.isFinite(num)) {
      if (!sc.lh.has(num)) out.push({ index: m.index, match: m[0], kind: 'lh', value: v });
    } else {
      out.push({ index: m.index, match: m[0], kind: 'lh', value: v });
    }
  }
  // Inline React style: letterSpacing: 'Nem' | letterSpacing: N (numeric = px in RN, off)
  const rxLsInline = /\bletterSpacing\s*:\s*['"`]?(-?\d+(?:\.\d+)?(?:px|em|rem|%)?)['"`]?/g;
  while ((m = rxLsInline.exec(text)) !== null) {
    const v = m[1].trim();
    if (!lsScale.has(normLs(v))) out.push({ index: m.index, match: m[0], kind: 'ls', value: v });
  }
  // CSS declaration: line-height: N | line-height: Nunit
  const rxLhCss = /\bline-height\s*:\s*(-?\d+(?:\.\d+)?(?:px|em|rem|%)?)/gi;
  while ((m = rxLhCss.exec(text)) !== null) {
    const v = m[1].trim();
    const num = Number(v);
    if (Number.isFinite(num)) {
      if (!sc.lh.has(num)) out.push({ index: m.index, match: m[0], kind: 'lh', value: v });
    } else {
      out.push({ index: m.index, match: m[0], kind: 'lh', value: v });
    }
  }
  // CSS declaration: letter-spacing: Nunit
  const rxLsCss = /\bletter-spacing\s*:\s*(-?\d+(?:\.\d+)?(?:px|em|rem|%)?)/gi;
  while ((m = rxLsCss.exec(text)) !== null) {
    const v = m[1].trim();
    if (!lsScale.has(normLs(v))) out.push({ index: m.index, match: m[0], kind: 'ls', value: v });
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
  const scales = loadScales();
  const bridge = loadTailwindBridge();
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
      const violations = extractLhLsOffScale(lines[i], scales, bridge);
      if (violations.length > 0) hits.add(`${rel}:${i + 1}`);
    }
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-16c · pre-existing off-scale line-height / letter-spacing declarations in .tsx/.ts/.css (bootstrap = DS-4 red map · DR-61 · DR-62)', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 fixes`);
  }
  if (newHits.length > 0) {
    const lhList = [...scales.lh].sort((a, b) => a - b).join(', ');
    const lsList = [...scales.ls].join(', ');
    console.error(`\n${TAG} FAIL · ${newHits.length} new off-scale line-height/letter-spacing declaration(s) outside baseline (scanned ${files.length} file):`);
    for (const h of newHits.slice(0, 40)) console.error(`  · ${h}`);
    if (newHits.length > 40) console.error(`  … and ${newHits.length - 40} more`);
    console.error(`
${TAG} L1-SPEC §1.5b · DR-61/DR-62: line-height scale = {${lhList}} (unitless) · letter-spacing scale = {${lsList}}.
  --lh-tight   1.25   --lh-normal   1.45   --lh-relaxed  1.6
  --ls-tight  -0.01em --ls-normal   0      --ls-wide     0.04em
Fix: in .tsx use the L3 class carrying the token · in .css use \`line-height: var(--lh-<step>);\` / \`letter-spacing: var(--ls-<step>);\` · in Tailwind pin to an in-scale arbitrary or wire a Tailwind bridge to --lh-*/--ls-*.
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} file · 0 new off-scale lh/ls · ${baseline.size} baseline`);
  process.exit(0);
}
