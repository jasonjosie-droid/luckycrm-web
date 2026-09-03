#!/usr/bin/env node
// kt-ds-g17-motion-duration · K-DS-GUARD (NGƯỠNG) · G-17
//
// SOURCE: §DS-3 BỔ SUNG G-17 · L1-SPEC §1.9 (--motion-* 5-value scale) ·
//        K-DS_PLAN §9.1 DR-05 (Ant: 0.1s/0.2s/0.3s) + §9.1c DR-57 (MUI:
//        enter 225ms > leave 195ms · asymmetric) · K-DS_EXECUTOR "Phán ca 9
//        · LÔ 0-S" guard sequence · #8 of 10.
//
// LUẬT (G-17): every animation/transition duration whose value is not in the
// --motion-* token scale is forbidden. Scale = {100, 195, 200, 225, 300} ms:
//   --motion-fast   100ms  state: hover · focus · press
//   --motion-base   200ms  component internal: collapse · fade
//   --motion-slow   300ms  surface: modal · drawer
//   --motion-enter  225ms  entering the screen (MUI DR-57 asymmetric)
//   --motion-leave  195ms  leaving the screen (faster than enter)
//
// Shapes scanned (mirrors G-16/G-16c pattern of bridge-first for named classes):
//   · Tailwind arbitrary  duration-[Nms] / duration-[N.Ns]
//   · Tailwind NAMED      duration-<name> · bridged (fast/base/slow/enter/
//                         leave) = ON-scale by construction (var(--motion-*));
//                         non-bridged default numeric names (75/100/150/200/
//                         300/500/700/1000) compared to scale
//   · Inline React        transitionDuration: 'Nms' | animationDuration: 'Nms'
//   · CSS decl            transition-duration: N | animation-duration: N
//   · Shorthand (both)    transition: <prop> <time> <ease> [<delay>] · comma-
//                         separated variants · inline JS string forms
//                         animation: <name> <time> <ease> · comma-separated
//                         Every ms/s literal INSIDE the shorthand value is
//                         extracted and checked against scale. Survey cats
//                         `1f-motion-css` (21 rows) and `1f-motion-hardcoded`
//                         (7 rows) are all shorthand form in src — dropping
//                         shorthand would leave M3 with a 28-row hole.
//
// Ⓜ RED→GREEN (fixture-driven via pure fn `extractDurationOffScale`):
//   RED   · Tailwind arb  duration-[500ms]        → hits=1 [{value:'500ms'}]
//   GREEN · replace with  duration-[200ms]         → hits=0 []
//   RED   · Tailwind name duration-500             → hits=1 [{value:'500ms', src:'default:500'}]
//   GREEN · replace with  duration-base (bridged)  → hits=0 []
//   RED   · Inline React  transitionDuration: '500ms' → hits=1
//   GREEN · replace with  transitionDuration: '200ms' → hits=0
//   RED   · CSS decl      animation-duration: 500ms   → hits=1
//   GREEN · replace with  animation-duration: 300ms   → hits=0
//
// Bootstrap baseline: whatever off-scale duration sites currently exist in
// src/**/*.{tsx,ts,css}. That IS the DS-4 red map.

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
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g17-motion-duration.txt');
const TAG = '[kt-ds-g17-motion-duration · G-17]';

// Tailwind v3 DEFAULT transitionDuration values (ms). Only used when a name
// is present here but absent from the bridge. Names in bridge that shadow
// these defaults are skipped as ON-scale.
const TAILWIND_DEFAULT_DURATION_MS = Object.freeze({
  '75': 75, '100': 100, '150': 150, '200': 200,
  '300': 300, '500': 500, '700': 700, '1000': 1000,
});

const FALLBACK_SCALE_MS = new Set([100, 195, 200, 225, 300]);
function loadMotionScale() {
  const globalsPath = join(SRC, 'app', 'globals.css');
  try {
    const raw = readFileSync(globalsPath, 'utf8');
    const scale = new Set();
    // Match the ROOT :root declaration values (skip the reduced-motion override
    // block). Rule: only the FIRST occurrence of each --motion-<name> lands in
    // the scale; the reduced-motion override (--motion-fast: 0.01ms) is a
    // media-query variant and would poison the scale with 0.01.
    const rx = /--motion-(fast|base|slow|enter|leave)\s*:\s*(\d+(?:\.\d+)?)ms/gi;
    const seen = new Set();
    let m;
    while ((m = rx.exec(raw)) !== null) {
      const name = m[1].toLowerCase();
      if (seen.has(name)) continue;
      seen.add(name);
      scale.add(Number(m[2]));
    }
    if (scale.size === 0) return FALLBACK_SCALE_MS;
    return scale;
  } catch { return FALLBACK_SCALE_MS; }
}

// Bridge KEYS from tailwind.config.ts extend.transitionDuration.
const FALLBACK_TW_DURATION_KEYS = new Set(['fast', 'base', 'slow', 'enter', 'leave']);
function loadTailwindDurationBridge() {
  const cfgPath = join(ROOT, 'tailwind.config.ts');
  try {
    const raw = readFileSync(cfgPath, 'utf8');
    const start = raw.search(/\btransitionDuration\s*:\s*\{/);
    if (start < 0) return FALLBACK_TW_DURATION_KEYS;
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
    return keys.size > 0 ? keys : FALLBACK_TW_DURATION_KEYS;
  } catch { return FALLBACK_TW_DURATION_KEYS; }
}

// Convert a duration value string (`200ms` | `0.2s` | `0.3s`) to milliseconds.
// Returns null if the string does not parse as a time value.
function toMs(str) {
  const s = String(str).trim().toLowerCase();
  let m = s.match(/^(-?\d+(?:\.\d+)?)ms$/);
  if (m) return Number(m[1]);
  m = s.match(/^(-?\d+(?:\.\d+)?)s$/);
  if (m) return Number(m[1]) * 1000;
  const n = Number(s);
  if (Number.isFinite(n)) return n; // bare number treated as ms
  return null;
}

// Pure fn: return Array<{ index, match, value }> for every duration literal
// whose ms-normalized value is NOT in `scale`.
export function extractDurationOffScale(text, scale, bridgeKeys) {
  const s = scale || loadMotionScale();
  const bk = bridgeKeys || loadTailwindDurationBridge();
  const out = [];
  // Tailwind arbitrary: duration-[Nms] / duration-[N.Ns]
  const rxTwArb = /(?:^|[^\w-])duration-\[([^\]]+)\]/g;
  let m;
  while ((m = rxTwArb.exec(text)) !== null) {
    const v = m[1].trim();
    const ms = toMs(v);
    if (ms == null || !s.has(ms)) out.push({ index: m.index, match: m[0], value: v });
  }
  // Tailwind NAMED: duration-<name>. Bridged ⇒ ON; default numeric ⇒ check.
  const rxTwNamed = /(?:^|[^\w-])duration-([a-z0-9]+)(?![\w-])/gi;
  while ((m = rxTwNamed.exec(text)) !== null) {
    const key = m[1].toLowerCase();
    if (bk.has(key)) continue;
    if (!(key in TAILWIND_DEFAULT_DURATION_MS)) continue;
    const ms = TAILWIND_DEFAULT_DURATION_MS[key];
    if (!s.has(ms)) out.push({ index: m.index, match: m[0], value: `${ms}ms` });
  }
  // Inline React style: transitionDuration | animationDuration
  const rxInline = /\b(?:transitionDuration|animationDuration)\s*:\s*['"`]?(\d+(?:\.\d+)?(?:ms|s)?)['"`]?/g;
  while ((m = rxInline.exec(text)) !== null) {
    const v = m[1].trim();
    const ms = toMs(v);
    if (ms == null || !s.has(ms)) out.push({ index: m.index, match: m[0], value: v });
  }
  // CSS declaration: transition-duration | animation-duration
  const rxCss = /\b(?:transition-duration|animation-duration)\s*:\s*(\d+(?:\.\d+)?(?:ms|s)?)/gi;
  while ((m = rxCss.exec(text)) !== null) {
    const v = m[1].trim();
    const ms = toMs(v);
    if (ms == null || !s.has(ms)) out.push({ index: m.index, match: m[0], value: v });
  }
  // Shorthand: transition: <value>  |  animation: <value>  (CSS or inline JS
  // string). Capture the value up to a `;`, `}`, closing quote, or newline;
  // then extract every ms/s time literal from inside it and check each.
  // Boundary before `transition:`/`animation:` requires non-word (avoid
  // matching `transition-duration:` again which starts with `transition-`).
  const rxShort = /(?:^|[^\w-])(transition|animation)\s*:\s*(?:['"`])?([^;}'"`\n]+)/g;
  while ((m = rxShort.exec(text)) !== null) {
    const val = m[2];
    const rxTime = /(\d+(?:\.\d+)?)(ms|s)\b/g;
    let tm;
    while ((tm = rxTime.exec(val)) !== null) {
      const raw = `${tm[1]}${tm[2]}`;
      const ms = toMs(raw);
      if (ms == null || !s.has(ms)) {
        out.push({ index: m.index, match: `${m[1]}: … ${raw}`, value: raw });
        break; // one hit per shorthand occurrence is enough (line-level de-dup)
      }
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
  const scale = loadMotionScale();
  const bridgeKeys = loadTailwindDurationBridge();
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
      const violations = extractDurationOffScale(lines[i], scale, bridgeKeys);
      if (violations.length > 0) hits.add(`${rel}:${i + 1}`);
    }
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-17 · pre-existing off-scale transition/animation duration literals in .tsx/.ts/.css (bootstrap = DS-4 red map · DR-05 Ant + DR-57 MUI asymmetric)', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 fixes`);
  }
  if (newHits.length > 0) {
    const scaleList = [...scale].sort((a, b) => a - b).map(v => `${v}ms`).join(', ');
    console.error(`\n${TAG} FAIL · ${newHits.length} new off-scale duration(s) outside baseline (scanned ${files.length} file):`);
    for (const h of newHits.slice(0, 40)) console.error(`  · ${h}`);
    if (newHits.length > 40) console.error(`  … and ${newHits.length - 40} more`);
    console.error(`
${TAG} L1-SPEC §1.9 · DR-05 (Ant) + DR-57 (MUI asymmetric): duration scale = {${scaleList}}.
  --motion-fast   100ms   state (hover/focus/press)
  --motion-base   200ms   component internal (collapse/fade)
  --motion-slow   300ms   surface (modal/drawer)
  --motion-enter  225ms   entering the screen
  --motion-leave  195ms   leaving the screen (faster than enter · MUI asymmetric)
Fix: in .tsx use the L3 class carrying the token · in .css use \`transition-duration: var(--motion-<step>);\` · in Tailwind pin to a bridged name (duration-fast/base/slow/enter/leave) or an in-scale arbitrary.
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} file · 0 new off-scale duration · ${baseline.size} baseline`);
  process.exit(0);
}
