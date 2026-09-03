#!/usr/bin/env node
// kt-ds-g16b-fontweight · K-DS-GUARD (NGƯỠNG) · G-16b
//
// SOURCE: §DS-3 BỔ SUNG G-16b · L1-SPEC §1.5 (--weight-* 3-value scale) ·
//        K-DS_PLAN §9.1b DR-27 (Ant Design: chỉ hai nét 400 · 600) · UI_LAW
//        §1.2 S-19 (dấu thanh tiếng Việt trên nền có sắc cần nét 500 · exception
//        duy nhất) · K-DS_EXECUTOR "Phán ca 9 · LÔ 0-S" guard sequence · #6 of 10.
//
// LUẬT (G-16b): every font-weight declaration whose numeric weight is not in
// the --weight-* token scale is forbidden. Scale = {400, 500, 600}:
//   --weight-regular  400   default body/UI
//   --weight-vi-tint  500   Vietnamese diacritics on tinted background (S-19)
//   --weight-strong   600   emphasis (never 700+)
// Tailwind weight classes map to numeric weights (font-thin=100, font-medium=500,
// font-bold=700, …); a hit fires when the mapped weight is not in scale.
// Tailwind FAMILY classes (font-sans / -serif / -mono / -body / -heading)
// are style-family, NOT weight, and are deliberately NOT matched.
// CSS/JS named weights (normal=400, bold=700, bolder=900, lighter=100) map
// via MDN's numeric equivalents. Arbitrary `font-[N]` and inline React
// `fontWeight: N` / `fontWeight: 'name'` are checked in all three surfaces.
//
// Ⓜ RED→GREEN (fixture-driven via pure fn `extractFontWeightOffScale`):
//   RED   · text with `font-bold`       → returns [{value: '700'}]
//   GREEN · replace with `font-medium`  → returns []
//   RED   · text with `fontWeight: 300` → returns [{value: '300'}]
//   GREEN · replace with `fontWeight: 400` → returns []
//   RED   · CSS `font-weight: 700`      → returns [{value: '700'}]
//   GREEN · replace with `font-weight: 600` → returns []
//
// Bootstrap baseline: whatever off-scale font-weight sites currently exist
// in src/**/*.{tsx,ts,css}. That IS the DS-4 red map — the sweep migrates
// each to the nearest --weight-* token. Baseline shrinks only.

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
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g16b-fontweight.txt');
const TAG = '[kt-ds-g16b-fontweight · G-16b]';

// Tailwind's `font-<name>` weight-class → numeric weight. Family classes
// (sans, serif, mono, body, heading) are intentionally absent so G-16b
// never fires on them.
const TAILWIND_WEIGHT_MAP = Object.freeze({
  thin: 100, extralight: 200, light: 300, normal: 400,
  medium: 500, semibold: 600, bold: 700, extrabold: 800, black: 900,
});
// CSS/JS named weights per MDN.
const CSS_NAMED_WEIGHT_MAP = Object.freeze({
  normal: 400, bold: 700, lighter: 100, bolder: 900,
});

// Reads the --weight-* scale from globals.css so the guard tracks the token
// layer (R7 · never chép hằng số thang vào test). Falls back to R9-1-locked
// {400, 500, 600} if globals.css is unreadable (should never happen).
const FALLBACK_SCALE = new Set([400, 500, 600]);
function loadWeightScale() {
  const globalsPath = join(SRC, 'app', 'globals.css');
  try {
    const raw = readFileSync(globalsPath, 'utf8');
    const scale = new Set();
    const rx = /--weight-[a-z0-9-]+\s*:\s*(\d+)\s*;/gi;
    let m;
    while ((m = rx.exec(raw)) !== null) scale.add(Number(m[1]));
    if (scale.size === 0) return FALLBACK_SCALE;
    return scale;
  } catch { return FALLBACK_SCALE; }
}

// Pure fn: given a text (line or fragment), return
//   Array<{ index, match, value }>
// for every font-weight literal whose numeric weight is NOT in `scale`.
// `scale` defaults to the current --weight-* set read from globals.css.
export function extractFontWeightOffScale(text, scale) {
  const s = scale || loadWeightScale();
  const out = [];
  // Tailwind weight class: font-<name> where name is a known weight (not
  // family). Requires non-word / non-hyphen boundary before to avoid mid-
  // identifier hits (`.myfont-bold` won't match; `\bfont-bold` will).
  const rxTw = /(?:^|[^\w-])font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)\b/g;
  let m;
  while ((m = rxTw.exec(text)) !== null) {
    const v = TAILWIND_WEIGHT_MAP[m[1]];
    if (v != null && !s.has(v)) out.push({ index: m.index, match: m[0], value: String(v) });
  }
  // Tailwind arbitrary: font-[N] where N is a numeric weight (100-900)
  const rxTwArb = /(?:^|[^\w-])font-\[(\d+)\]/g;
  while ((m = rxTwArb.exec(text)) !== null) {
    const v = Number(m[1]);
    if (!s.has(v)) out.push({ index: m.index, match: m[0], value: m[1] });
  }
  // Inline React style: fontWeight: N | fontWeight: 'name' | fontWeight: "N"
  const rxInline = /\bfontWeight\s*:\s*['"`]?(\d+|thin|extralight|light|normal|medium|semibold|bold|extrabold|black|lighter|bolder)['"`]?/g;
  while ((m = rxInline.exec(text)) !== null) {
    const tok = m[1];
    const v = /^\d+$/.test(tok)
      ? Number(tok)
      : (TAILWIND_WEIGHT_MAP[tok] ?? CSS_NAMED_WEIGHT_MAP[tok] ?? null);
    if (v != null && !s.has(v)) out.push({ index: m.index, match: m[0], value: String(v) });
  }
  // CSS declaration: font-weight: N | font-weight: <name>
  const rxCss = /\bfont-weight\s*:\s*(\d+|normal|bold|lighter|bolder)/gi;
  while ((m = rxCss.exec(text)) !== null) {
    const tok = m[1].toLowerCase();
    const v = /^\d+$/.test(tok) ? Number(tok) : (CSS_NAMED_WEIGHT_MAP[tok] ?? null);
    if (v != null && !s.has(v)) out.push({ index: m.index, match: m[0], value: String(v) });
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
  const scale = loadWeightScale();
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
      const violations = extractFontWeightOffScale(lines[i], scale);
      if (violations.length > 0) hits.add(`${rel}:${i + 1}`);
    }
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-16b · pre-existing off-scale font-weight declarations in .tsx/.ts/.css (bootstrap = DS-4 red map · Ant DR-27 · S-19 vi-tint exception)', { rootDir: ROOT });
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
    console.error(`\n${TAG} FAIL · ${newHits.length} new off-scale font-weight declaration(s) outside baseline (scanned ${files.length} file):`);
    for (const h of newHits.slice(0, 40)) console.error(`  · ${h}`);
    if (newHits.length > 40) console.error(`  … and ${newHits.length - 40} more`);
    console.error(`
${TAG} L1-SPEC §1.5 · DR-27 (Ant) + S-19 (VN diacritics): font-weight scale is EXACTLY 3 values: ${scaleList}.
  --weight-regular  400   default body/UI
  --weight-vi-tint  500   Vietnamese diacritics on tinted background (S-19 only)
  --weight-strong   600   emphasis (never 700+)
Fix: in .tsx use the L3 class carrying the token · in .css use \`font-weight: var(--weight-<step>);\` · in Tailwind pin to an in-scale name (font-normal / font-medium / font-semibold).
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} file · 0 new off-scale font-weight · ${baseline.size} baseline`);
  process.exit(0);
}
