#!/usr/bin/env node
// kt-ds-g16-fontsize · K-DS-GUARD (NGƯỠNG) · G-16
//
// SOURCE: §DS-3 BỔ SUNG G-16 · L1-SPEC §1.5 (--type-* 9-step scale) · MASTER
//        _ADJUDICATIONS §1 R9-1 (thang cỡ chữ = 9 nấc {10,11,12,13,14,16,20,28,34}px
//        · GIỮ NGUYÊN L1-SPEC · no rescale) · K-DS_EXECUTOR "Phán ca 9 · LÔ 0-S"
//        guard sequence · #5 of 10.
//
// LUẬT (G-16): every font-size value written outside the --type-* token scale is
// forbidden. The scale is EXACTLY 9 values:
//   --type-2xs 10 · --type-xs 11 · --type-sm 12 · --type-base 13 · --type-md 14
//   · --type-lg 16 · --type-xl 20 · --type-2xl 28 · --type-3xl 34   (all px)
// Any Tailwind arbitrary `text-[Npx]` / `text-[N.5px]`, inline `fontSize: N` /
// `fontSize: 'Npx'`, or CSS `font-size: Npx` whose N is not in the scale is
// a hit. Values already inside the scale are legit and NOT a hit — pinning to
// e.g. `text-[13px]` when `--type-base = 13px` is redundant but not a defect
// under G-16's remit (a separate "prefer token over literal" guard could flag
// it later · out of scope for the value-off-scale rule).
//
// Ⓜ RED→GREEN (fixture-driven via pure fn `extractFontSizeOffScale`):
//   RED   · scan text with `text-[13.5px]` → returns [{value: '13.5'}]
//   GREEN · replace with `text-[14px]` → returns []
//
// Bootstrap baseline: whatever off-scale font-size sites currently exist in
// src/**/*.{tsx,ts,css}. That IS the DS-4 red map — the sweep migrates each
// to the nearest --type-* token. Baseline shrinks only.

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
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g16-fontsize.txt');
const TAG = '[kt-ds-g16-fontsize · G-16]';

// Reads the --type-* scale from globals.css so the guard tracks the token
// layer (R7 · never chép hằng số thang vào test). If globals.css is missing
// (should never happen · same-tree scan), falls back to the R9-1-locked set.
const FALLBACK_SCALE = new Set([10, 11, 12, 13, 14, 16, 20, 28, 34]);
function loadTypeScale() {
  const globalsPath = join(SRC, 'app', 'globals.css');
  try {
    const raw = readFileSync(globalsPath, 'utf8');
    const scale = new Set();
    const rx = /--type-[a-z0-9]+\s*:\s*(\d+(?:\.\d+)?)px/gi;
    let m;
    while ((m = rx.exec(raw)) !== null) scale.add(Number(m[1]));
    if (scale.size === 0) return FALLBACK_SCALE;
    return scale;
  } catch { return FALLBACK_SCALE; }
}

// Reads the bridged fontSize KEYS from tailwind.config.ts. Any Tailwind named
// class `text-<key>` whose <key> is bridged points at var(--type-*) and is
// ON-scale by construction (MASTER phán ca 10 · báo cáo #3 FIX-1). Falls back
// to the R7 default extend key set if the config is unreadable.
const FALLBACK_TW_FONTSIZE_KEYS = new Set(['2xs', 'xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl', '3xl']);
function loadTailwindFontSizeBridge() {
  const cfgPath = join(ROOT, 'tailwind.config.ts');
  try {
    const raw = readFileSync(cfgPath, 'utf8');
    // Find `fontSize: { ... }` inside extend. Simple brace-matched extraction.
    const start = raw.search(/\bfontSize\s*:\s*\{/);
    if (start < 0) return FALLBACK_TW_FONTSIZE_KEYS;
    const bodyStart = raw.indexOf('{', start) + 1;
    let depth = 1;
    let i = bodyStart;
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
    return keys.size > 0 ? keys : FALLBACK_TW_FONTSIZE_KEYS;
  } catch { return FALLBACK_TW_FONTSIZE_KEYS; }
}

// Tailwind v3 DEFAULT font-size values (px), for named classes NOT in the
// bridge. Used only when a class name is present in this map but absent from
// the bridge set — then we compare the default px value against `scale`.
const TAILWIND_DEFAULT_FONTSIZE_PX = Object.freeze({
  'xs': 12, 'sm': 14, 'base': 16, 'lg': 18, 'xl': 20,
  '2xl': 24, '3xl': 30, '4xl': 36, '5xl': 48,
  '6xl': 60, '7xl': 72, '8xl': 96, '9xl': 128,
});

// Pure fn: given a text (line or fragment), return
//   Array<{ index, match, value }>
// for every font-size literal whose numeric value is NOT in `scale`.
// Matches four shapes (Tailwind arbitrary, Tailwind NAMED, inline React
// style, CSS decl). `scale` defaults to the current --type-* set read from
// globals.css; `bridgeKeys` defaults to the current fontSize bridge KEYS
// read from tailwind.config.ts (MASTER phán ca 10 · báo cáo #3 FIX-1).
export function extractFontSizeOffScale(text, scale, bridgeKeys) {
  const s = scale || loadTypeScale();
  const bk = bridgeKeys || loadTailwindFontSizeBridge();
  const out = [];
  // Tailwind arbitrary: text-[Npx] · text-[N.Mpx]. Requires an alphanumeric
  // boundary before `text-[` to avoid mid-identifier hits.
  const rxTailwind = /(?:^|[^\w-])text-\[(\d+(?:\.\d+)?)px\]/g;
  let m;
  while ((m = rxTailwind.exec(text)) !== null) {
    const v = Number(m[1]);
    if (!s.has(v)) out.push({ index: m.index, match: m[0], value: m[1] });
  }
  // Tailwind NAMED: text-<name>. Names in the bridge are ON-scale by construction
  // (var(--type-*)); names NOT in the bridge but present in Tailwind's default
  // fontSize map are checked against `scale`. Unknown names are skipped.
  // Match keys with digits+letters (2xs, 3xl) via [\w]+; exclude the arbitrary
  // form (`text-[...]`) already handled above and colour utilities `text-<name>`
  // where <name> is a colour (colours are alphanumeric — differentiator: we
  // only check names in TAILWIND_DEFAULT_FONTSIZE_PX + bridge).
  const rxTwNamed = /(?:^|[^\w-])text-([a-z0-9]+)(?![\w-])/gi;
  while ((m = rxTwNamed.exec(text)) !== null) {
    const key = m[1].toLowerCase();
    if (bk.has(key)) continue;                                   // bridged ⇒ on-scale
    if (!(key in TAILWIND_DEFAULT_FONTSIZE_PX)) continue;        // not a size name
    const v = TAILWIND_DEFAULT_FONTSIZE_PX[key];
    if (!s.has(v)) out.push({ index: m.index, match: m[0], value: String(v) });
  }
  // Inline React style: fontSize: N | fontSize: 'Npx' | fontSize: "Npx" etc.
  const rxInline = /\bfontSize\s*:\s*['"`]?(\d+(?:\.\d+)?)(?:px)?['"`]?/g;
  while ((m = rxInline.exec(text)) !== null) {
    const v = Number(m[1]);
    if (!s.has(v)) out.push({ index: m.index, match: m[0], value: m[1] });
  }
  // CSS declaration: font-size: Npx
  const rxCss = /\bfont-size\s*:\s*(\d+(?:\.\d+)?)px/gi;
  while ((m = rxCss.exec(text)) !== null) {
    const v = Number(m[1]);
    if (!s.has(v)) out.push({ index: m.index, match: m[0], value: m[1] });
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
  const scale = loadTypeScale();
  const bridgeKeys = loadTailwindFontSizeBridge();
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
      const violations = extractFontSizeOffScale(lines[i], scale, bridgeKeys);
      if (violations.length > 0) hits.add(`${rel}:${i + 1}`);
    }
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-16 · pre-existing off-scale font-size literals in .tsx/.ts/.css (bootstrap = DS-4 red map)', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 fixes`);
  }
  if (newHits.length > 0) {
    const scaleList = [...scale].sort((a, b) => a - b).join(', ');
    console.error(`\n${TAG} FAIL · ${newHits.length} new off-scale font-size literal(s) outside baseline (scanned ${files.length} file):`);
    for (const h of newHits.slice(0, 40)) console.error(`  · ${h}`);
    if (newHits.length > 40) console.error(`  … and ${newHits.length - 40} more`);
    console.error(`
${TAG} L1-SPEC §1.5 · R9-1 lock: font-size scale is EXACTLY 9 values: ${scaleList} (px).
Fix: change the literal to the nearest --type-* token · in .tsx use the L3
class carrying the token · in .css use \`font-size: var(--type-<step>);\` · in
Tailwind pin to an in-scale arbitrary or wire a Tailwind bridge to --type-*.
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} file · 0 new off-scale font-size · ${baseline.size} baseline`);
  process.exit(0);
}
