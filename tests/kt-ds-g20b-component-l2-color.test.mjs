#!/usr/bin/env node
// kt-ds-g20b-component-l2-color · K-DS-GUARD (NGƯỠNG) · G-20b
//
// SOURCE: §DS-3 BỔ SUNG · K-DS_PLAN §2.1 BD-03 (a .tsx/.ts consumer takes
//        colour from an L3 component class (.lp-* + data-palette), never from
//        var(--L1) — AND NOT from var(--L2) either; an L2 alias is not a fix)
//        · MASTER phán ca 9 · 03/09 report-#1 correction 2 · BD-03 RULING · 03/09
//        (ONE guard for L2 + legacy business families together · baseline = 100%
//        of current hits · chart/data-viz exemption per D329).
//
// LUẬT (G-20b): the L2 half of BD-03. A .tsx/.ts file MUST NOT read a Tier-2
// semantic token OR a legacy business token via `var(--...)`. Colour comes
// from an L3 class (`.lp-*[data-palette=...]`) which internally reads L2
// which internally reads L1 — one chain, the consumer stays on L3.
//
// Sister to G-20 (which catches the L1 half). Same walk, same runners; own
// baseline. Together G-20 + G-20b enforce BD-03 end-to-end.
//
// Whitelist of ALLOWED var() reads in components (L1 non-color STRUCTURAL axes
// that components legitimately compose via style or Tailwind arbitrary):
//   --sp-*  --type-*  --weight-*  --lh-*  --ls-*  --radius-*  --motion-*
//   --ease-*  --z-*  --bp-*  --font-*  --ctl-*  --sel-*  --shadow-panel
//   --size-unit  (any future non-color L1 axis added later)
// Anything else read from .tsx/.ts is a BD-03 hit — including bare tokens
// (--action · --fg · --bg · --border · --surface · --ink · --anchor · --chrome
// · --focus-ring · --chart-series-* · --data-* · --state-* · --cat-* ·
// --drawer-* · --console-* ...) and legacy business tokens (--status-* ·
// --badge-* · --nav-* · --muted · --fire · --decorative · --link-fg ·
// --bg-alt · --bg-soft · --muted-bg · --text-primary · --text-secondary ·
// --text-on-solid · --text-on-console · --surface-raised · --surface-page ·
// --surface-panel · --surface-1 · --surface-2 · --surface-console).
//
// L1-color hits are NOT emitted here — G-20 owns those. Rule: if a token
// matches the L1-color pattern imported from G-20's spirit (see the local
// isL1ColorToken() below · kept independent so this file is self-contained),
// it is skipped by G-20b (G-20 will fire).
//
// EXEMPTION (D329 · exactly one class): chart / data-viz components that
// must read `--chart-series-*` / `--data-*` values into JS (for SVG/canvas
// composition · runtime rects/paths that CSS class can't paint). The
// runnable verify() for a candidate file has two conjunctive checks:
//   1. file renders `<svg>` / `<canvas>` OR imports a chart library
//      (recharts · chart.js · d3 · apexcharts · nivo · visx · echarts)
//   2. the read token belongs to the chart/data family (--chart-* / --data-*)
// Both must hold per hit. A file that renders SVG but reads --status-good-bg
// is NOT exempt for that read (belongs to legacy family). A file that reads
// --chart-series-6 without rendering SVG/canvas/importing chart lib is NOT
// exempt (probably wrong scope · flag it).
//
// Ⓜ RED→GREEN (fixture-driven · same throwaway-file pattern as G-20):
//   RED   · inject `<div style={{ color: 'var(--fg)' }}/>` in a fresh
//           `src/components/__g20b_mtest__.tsx` → guard FAILs · 1 new hit
//   GREEN · rm the fixture → PASS
//
// Bootstrap baseline: 100% of current hits (per BD-03 ruling · nothing is
// excluded because L3 layer lands dark at DS-2 lô 4 · no component today
// CAN comply). DS-4 lô A→F shrinks the baseline as the L3 sweep lands.
//
// Sidecar export `L2_HIT_TOKENS` — for each hit, `{ file, line, token }`
// so `_survey/scan/ds4-count.mjs` can count per lot / per family without
// re-scanning source (L-02 · sole source of truth for the L2 red map).

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g20b-component-l2-color.txt');
const TAG = '[kt-ds-g20b-component-l2-color · G-20b]';

const EXTS = new Set(['.tsx', '.ts']);
const ROOTS = [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components')];
const files = [];
function walk(dir) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (EXTS.has(extname(name))) files.push(p);
  }
}
for (const r of ROOTS) walk(r);

// Non-color L1 STRUCTURAL axes — always allowed in components.
export const NON_COLOR_L1_AXIS_PATTERNS = Object.freeze([
  /^--sp(?:-|$)/,       /^--type(?:-|$)/,     /^--weight(?:-|$)/,
  /^--lh(?:-|$)/,       /^--ls(?:-|$)/,       /^--radius(?:-|$)/,
  /^--motion(?:-|$)/,   /^--ease(?:-|$)/,     /^--z(?:-|$)/,
  /^--bp(?:-|$)/,       /^--font(?:-|$)/,     /^--ctl(?:-|$)/,
  /^--sel(?:-|$)/,      /^--shadow-panel$/,   /^--size-unit(?:-|$)/,
]);
export function isNonColorL1Axis(name) {
  for (const rx of NON_COLOR_L1_AXIS_PATTERNS) if (rx.test(name)) return true;
  return false;
}

// L1 COLOR token pattern (mirrors G-20 · kept local so this file is
// self-contained · L-02 preserved because each guard is its own single source).
const L1_COLOR_PATTERNS = [
  /^--ink-(?:[1-4]|line|hover|strong)$/,
  /^--c-[a-z][a-z0-9-]*$/,
  /^--accent-\d{2,3}$/,
  /^--surface-(?:layout|container|elevated|sunken)$/,
  /^--(?:good|bad|warn|info)-\d{2,3}$/,
  /^--raw-[a-z][a-z0-9-]*$/,
  /^--mix-[a-z][a-z0-9-]*$/,
  /^--n-\d{2,3}$/,
];
function isL1ColorToken(name) {
  for (const rx of L1_COLOR_PATTERNS) if (rx.test(name)) return true;
  return false;
}

// Chart/data family predicate for the exemption.
function isChartDataToken(name) {
  return /^--chart-|^--data-/.test(name);
}

// Runnable verify() for the chart/data-viz exemption class. Two conjunctive
// tests: file renders <svg>/<canvas> OR imports a chart lib.
const CHART_LIB_IMPORT_RX = /from\s+['"](?:recharts|chart\.js|d3|apexcharts|nivo|visx|echarts|@nivo\/|d3-|three)['"]|import\s+['"](?:recharts|chart\.js|d3|apexcharts|nivo|visx|echarts|@nivo\/|d3-|three)['"]/;
const CHART_RENDER_RX = /<svg[\s>]|<canvas[\s>]/;
function fileHasChartRender(text) {
  return CHART_RENDER_RX.test(text) || CHART_LIB_IMPORT_RX.test(text);
}

// RX to extract every `var(--<name>[, <fallback>])` occurrence.
const RX_VAR = /var\(\s*(--[a-zA-Z][a-zA-Z0-9_-]*)/g;

// Scan · collect hits with per-token detail (sidecar).
const hits = new Set();
export const L2_HIT_TOKENS = []; // Array<{ file, line, token }>
for (const f of files) {
  let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
  const scanned = stripComments(raw);
  const lines = scanned.split('\n');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  const fileIsChartExempt = fileHasChartRender(scanned);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let m;
    RX_VAR.lastIndex = 0;
    while ((m = RX_VAR.exec(line)) !== null) {
      const name = m[1];
      if (isNonColorL1Axis(name)) continue;   // allowed (structural axis)
      if (isL1ColorToken(name)) continue;      // G-20 owns L1 color · not G-20b's scope
      if (fileIsChartExempt && isChartDataToken(name)) continue; // exemption per D329
      hits.add(`${rel}:${i + 1}`);
      L2_HIT_TOKENS.push({ file: rel, line: i + 1, token: name });
    }
  }
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`);
  process.exit(1);
}

const invokedAsMain = typeof process.argv[1] === 'string'
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedAsMain) {
  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-20b · pre-existing .tsx/.ts reads of L2 semantic + legacy business tokens (bootstrap = 100% of hits · DS-4 red map · chart/data exempt for SVG/canvas files)', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 fixes`);
  }
  if (newHits.length > 0) {
    console.error(`\n${TAG} FAIL · ${newHits.length} new L2 / legacy-business token read in .tsx/.ts outside baseline (scanned ${files.length} file):`);
    for (const h of newHits.slice(0, 40)) {
      const idx = h.lastIndexOf(':');
      const file = h.slice(0, idx);
      const line = Number(h.slice(idx + 1));
      const token = (L2_HIT_TOKENS.find((t) => t.file === file && t.line === line) || {}).token;
      console.error(`  · ${h}${token ? ` · ${token}` : ''}`);
    }
    if (newHits.length > 40) console.error(`  … and ${newHits.length - 40} more`);
    console.error(`
${TAG} BD-03: a component takes colour from an L3 class (\`.lp-*\` + \`data-palette=…\`),
NEVER from var(--L1) — AND NOT from var(--L2) either; an L2 or legacy alias is
not a fix. Drop the \`style={{ …color: 'var(--…)'… }}\` (or similar inline var
read) and let the L3 component class carry the colour semantic. The L2 layer
exists to insulate L3 from L1 rotation — consumers stay on L3.
Exemption (D329): chart/data-viz files that render <svg>/<canvas> or import a
chart lib may read --chart-series-* / --data-* directly (composition in JS · CSS
class cannot paint arbitrary paths). Anything else needs the L3 class.
Non-color L1 axes (--sp/--type/--radius/--motion/--z/--bp/--lh/--ls/--ctl/--sel/
--font/--weight/--shadow-panel) are ALWAYS LEGIT.
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} file · 0 new L2/legacy read · ${baseline.size} baseline`);
  process.exit(0);
}
