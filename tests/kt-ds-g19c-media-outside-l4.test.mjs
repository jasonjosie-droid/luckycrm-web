#!/usr/bin/env node
// kt-ds-g19c-media-outside-l4 · K-DS-GUARD (NGƯỠNG) · G-19c · BD-12
//
// SOURCE: §DS-3 BỔ SUNG G-19c · BD-12 (@media không resolve var — buộc phải viết số
//        px thô ở tầng L4 · NGOẠI LỆ CƠ HỌC, không phải drift) · K-DS_EXECUTOR
//        "Phán ca 10 báo cáo #5" (G-19c after G-23b in the L3 group sequence) ·
//        L3 group new-guard sequence · LAST new-guard #6 of 6 (chain closes here).
//
// LUẬT (G-19c · BD-12): CSS @media conditions CANNOT resolve `var()` — the browser
// evaluates them at match time before the cascade populates custom properties. So
// breakpoint @media queries HAVE to write raw px values. That is a mechanical
// exception, not a design escape. L4-SPEC (`@layer lp.layout` block in
// src/styles/ds-layers.css, delimited by `K-DS L4 · LAYOUT · BẢN KHẮC · begin/end`
// markers) is the SANCTIONED HOME for every breakpoint @media declaration. Any
// breakpoint @media OUTSIDE those markers is a drift.
//
// Detection targets (RED):
//   Scanner A · scan src/**/*.css:
//     For each BREAKPOINT @media declaration (max-width / min-width with px value)
//     that sits OUTSIDE the L4-SPEC begin/end markers of ds-layers.css (or is in
//     ANY OTHER .css file where L4 markers don't exist at all) → RED.
//     Feature queries (prefers-reduced-motion, hover, orientation, aspect-ratio,
//     display-mode, color-gamut) are ACCEPTED — they don't participate in the
//     breakpoint scale and don't need L4-SPEC.
//   Scanner B · scan tailwind.config.ts:
//     Breakpoint @media (max-width | min-width) as a bare string inside the config
//     file is a leak — Tailwind holds breakpoints in the `theme.screens` object.
//     Any raw @media outside theme.screens → RED.
//
// L4-SPEC valid @media list (per BD-12 as written in ds-layers.css:271-280):
//   @media (max-width: 767.95px) · @media (min-width: 768px) · @media (min-width: 768px) and (max-width: 1023.95px)
// These are the sanctioned three (they land inside the L4 markers · not scanned RED).
//
// Ⓜ RED→GREEN (fixture-driven via pure fns · no src/ mutation):
//   CSS RED (bare .css)  · `@media (max-width: 500px) { .x { } }` in any .css       → 1 hit
//   CSS RED (outside L4) · ds-layers.css with @media BEFORE the L4-begin marker    → 1 hit
//   CSS GREEN (inside L4)· ds-layers.css with @media INSIDE the L4-begin/end marks → 0 hits
//   CSS GREEN (feature)  · `@media (prefers-reduced-motion: reduce) { … }` anywhere → 0 hits (feature query, not breakpoint)
//   CSS GREEN (hover)    · `@media (hover: none) { … }` anywhere                   → 0 hits
//   CFG RED (raw config) · `@media (max-width: 500px)` string in tailwind.config.ts → 1 hit
//   CFG GREEN (screens)  · `theme.screens = { sm: '480px', md: '768px', … }` object → 0 hits (proper Tailwind bridge)
//
// Bootstrap baseline: legacy breakpoint @media in globals.css + fund-workspace.css
// that predate L4-SPEC introduction. Per SHIP_DS-2 §HANDOFF item 3, DS-4 lô A
// deletes these atomically with the kt-ds-swap-L4 exemption removal.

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
const DS_LAYERS_CSS = join(SRC, 'styles', 'ds-layers.css');
const TAILWIND_CFG = join(ROOT, 'tailwind.config.ts');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g19c-media-outside-l4.txt');
const TAG = '[kt-ds-g19c-media-outside-l4 · G-19c · BD-12]';

// L4 markers as literal strings (must match ds-layers.css:203 + :300 verbatim
// after decoration bytes are stripped by strip-comments).
const L4_BEGIN_MARKER = 'K-DS L4 · LAYOUT · BẢN KHẮC · begin';
const L4_END_MARKER = 'K-DS L4 · LAYOUT · BẢN KHẮC · end';

// Breakpoint media features · these carry px values on a scale.
const BREAKPOINT_FEATURES = /^(?:max-width|min-width|max-height|min-height|width|height)$/i;

function walkCss(dir, out) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walkCss(p, out);
    else if (extname(name).toLowerCase() === '.css') out.push(p);
  }
}

// Pure fn: scan for BREAKPOINT @media declarations OUTSIDE the L4-SPEC markers.
// Feature queries (prefers-reduced-motion / hover / orientation / etc.) skipped.
// Args:
//   scannedText · CSS text with comments stripped (via strip-comments · blanks
//                 content but preserves newlines → line numbers align with raw)
//   isDsLayers  · true only for src/styles/ds-layers.css (L4 markers live there)
//   markerText  · text to search for L4 begin/end markers · defaults to scannedText.
//                 Callers scanning ds-layers.css MUST pass RAW text here because
//                 strip-comments blanks marker CONTENT (markers live inside /* */
//                 comments per the ds-layers.css convention).
export function scanCssMediaOutsideL4(scannedText, isDsLayers, markerText) {
  const hits = [];
  const text = scannedText;

  // Determine L4 range for ds-layers.css. Range = [beginLine, endLine] inclusive.
  let l4Begin = -1, l4End = -1;
  if (isDsLayers) {
    const mLines = (markerText || scannedText).split('\n');
    for (let i = 0; i < mLines.length; i++) {
      if (mLines[i].includes(L4_BEGIN_MARKER)) l4Begin = i + 1;
      else if (mLines[i].includes(L4_END_MARKER)) l4End = i + 1;
    }
  }

  // Find every @media declaration (top-level or nested) and its parenthesized
  // condition. Bare word `@media` followed by whitespace and `(feature: value)`.
  // Multi-condition (`and`, comma) — split condition list and check each for a
  // BREAKPOINT feature.
  const mediaRx = /@media\s+([^{]+?)\s*\{/g;
  let m;
  while ((m = mediaRx.exec(text)) !== null) {
    const conditionList = m[1].trim();
    // Determine line number.
    const line = text.slice(0, m.index).split('\n').length;
    // Skip if inside L4 range (only meaningful for ds-layers.css).
    if (isDsLayers && l4Begin > 0 && l4End > 0 && line > l4Begin && line < l4End) continue;
    // Parse each individual condition. Split by comma (media-query-list) and by
    // `and` (compound query). For a hit, at least one BREAKPOINT feature must
    // be present anywhere in the condition string.
    const featureRx = /\(\s*([a-z-]+)\s*:/gi;
    let fm;
    let isBreakpoint = false;
    while ((fm = featureRx.exec(conditionList)) !== null) {
      if (BREAKPOINT_FEATURES.test(fm[1])) {
        isBreakpoint = true;
        break;
      }
    }
    if (!isBreakpoint) continue;
    hits.push({ line, condition: conditionList });
  }
  return hits;
}

// Pure fn: given tailwind.config.ts text (comment-stripped by caller), return
// line numbers of `@media` string literals — Tailwind holds breakpoints in
// `theme.screens`, not raw @media strings.
export function scanTailwindConfigMedia(cfgText) {
  const hits = [];
  const lines = cfgText.split('\n');
  const mediaLiteralRx = /['"`]\s*@media\b/;
  for (let i = 0; i < lines.length; i++) {
    if (mediaLiteralRx.test(lines[i])) hits.push({ line: i + 1, sample: lines[i].trim().slice(0, 80) });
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
  const cssFiles = [];
  walkCss(SRC, cssFiles);
  const hits = new Set();
  const detailsByLoc = new Map();

  for (const f of cssFiles) {
    let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
    const scanned = stripComments(raw);
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    const isDsLayers = f === DS_LAYERS_CSS;
    const found = scanCssMediaOutsideL4(scanned, isDsLayers, isDsLayers ? raw : undefined);
    for (const h of found) {
      const loc = `${rel}:${h.line}`;
      hits.add(loc);
      if (!detailsByLoc.has(loc)) detailsByLoc.set(loc, []);
      detailsByLoc.get(loc).push({ ...h, source: 'css', file: rel });
    }
  }

  // Scanner B: tailwind.config.ts
  try {
    const cfgRaw = readFileSync(TAILWIND_CFG, 'utf8');
    const cfgScanned = stripComments(cfgRaw);
    const cfgHits = scanTailwindConfigMedia(cfgScanned);
    const cfgRel = relative(ROOT, TAILWIND_CFG).replace(/\\/g, '/');
    for (const h of cfgHits) {
      const loc = `${cfgRel}:${h.line}`;
      hits.add(loc);
      if (!detailsByLoc.has(loc)) detailsByLoc.set(loc, []);
      detailsByLoc.get(loc).push({ ...h, source: 'cfg', file: cfgRel });
    }
  } catch {}

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-19c · pre-existing breakpoint @media outside L4-SPEC markers (bootstrap = DS-4 lô A red map · atomic-delete with kt-ds-swap-L4 exemption removal)', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 lô A land`);
  }
  if (newHits.length > 0) {
    console.error(`\n${TAG} FAIL · ${newHits.length} new breakpoint @media outside L4-SPEC:`);
    for (const h of newHits) {
      const details = detailsByLoc.get(h) || [];
      const summary = details.map((d) => `${d.source}:${d.condition ?? d.sample ?? '@media'}`).join(', ');
      console.error(`  · ${h}  [${summary}]`);
    }
    console.error(`
${TAG} BD-12: @media conditions cannot resolve var() — L4-SPEC block in src/styles/ds-layers.css
is the SANCTIONED home for every breakpoint @media declaration. Component/L3/tailwind.config.ts
CẤM declare raw breakpoint @media.

Fix pattern:
  Move the @media rule INTO src/styles/ds-layers.css between the L4-BEGIN and L4-END markers
  (or drop the rule if the anatomy can be resolved with L2/L3 tokens instead).
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${cssFiles.length} .css + 1 tailwind.config.ts · 0 new · ${baseline.size} baseline`);
  process.exit(0);
}
