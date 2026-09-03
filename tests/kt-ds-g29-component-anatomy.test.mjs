#!/usr/bin/env node
// kt-ds-g29-component-anatomy · K-DS-GUARD (NGƯỠNG) · G-29 · DR-14..DR-18
//
// SOURCE: §DS-3 BỔ SUNG G-29 · DR-14 (premium-lib · .lp-nav-item icon slot) · DR-15
//        (premium-lib · .lp-nav-item[aria-current] marks current) · DR-16 (premium-lib
//        · .lp-table-frame toolbar + footer) · DR-17 (custom scrollbar via token) ·
//        DR-18 (ui-ux-pro-max · state completeness: loading · skeleton · empty · error)
//        K-DS_EXECUTOR "Phán ca 10 · L3 group new-guard sequence" · new-guard #2 of 4.
//
// LUẬT (G-29 · DR-14..DR-18): consumer markup that DUPLICATES the anatomy of a named L3
// component IS the "43 button variants" pathology — hand-rolled shapes proliferate
// across the codebase, and no single fix updates them all. Named components in L3 own
// the anatomy · consumers compose them.
//
// Detection (STARTER shape · MASTER rules on widening based on dry-run data):
//
//   RED clause 1 (hand-rolled divider) · a `<hr\b` tag in .tsx/.ts. HR is a native HTML
//     element that renders a divider directly; the DS way is a named .lp-divider (L3
//     gap · candidate to land in DS-4 lô A) or a border-side of a real container. Raw
//     <hr> in a component tree bypasses the naming contract.
//
//   RED clause 2 (hand-rolled skeleton) · a JSX className attribute containing the
//     Tailwind class `animate-pulse` whose SAME className does NOT include `lp-skeleton`.
//     L3 declares .lp-skeleton (src/styles/ds-layers.css:193) with the correct anatomy
//     (bg-sunken + radius-selector); consumers must compose it, not re-implement.
//
// Ⓜ RED→GREEN (pure fn · fixture-driven · no src/ mutation):
//   RED (div-hr)   · `<hr />`                                              → 1 hit
//   RED (skeleton) · `<div className="animate-pulse bg-gray-200 h-4" />`   → 1 hit
//   GREEN (named)  · `<div className="lp-skeleton h-4" />`                 → 0 hits
//   GREEN (compose)· `<div className="lp-skeleton animate-pulse h-4" />`   → 0 hits (lp-skeleton present)
//   GREEN (no-hr)  · `<Divider />` (JSX component reference, not HTML tag) → 0 hits
//
// Bootstrap baseline: whatever hand-rolled divider/skeleton anatomy sits in the tree
// today. That set IS the DR-14..DR-18 red map for DS-4's component-anatomy pass · sweep
// replaces each with the named component. Widening to detect additional anatomies
// (hand-rolled empty state / chip / nav-item / scrollbar) is deferred to MASTER's rule
// on dry-run data.

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g29-component-anatomy.txt');
const TAG = '[kt-ds-g29-component-anatomy · G-29 · DR-14..DR-18]';

// Raw HR tag — a native divider bypassing the .lp-divider naming contract.
const RX_HR_TAG = /<hr\b/;
// className attribute — capture the class string to inspect for animate-pulse / lp-skeleton.
// Supports single, double, and template-literal quotes for JSX className.
const RX_CLASSNAME = /className\s*=\s*(?:{`([^`]*)`}|['"]([^'"]*)['"])/g;

function walkTsx(dir, out) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walkTsx(p, out);
    else if (['.tsx', '.ts'].includes(extname(name).toLowerCase())) out.push(p);
  }
}

// Pure fn: given a JSX text (comment-stripped by caller for real files;
// short synthetic fragments pass straight through), return
//   Array<{ line, kind: 'hr'|'skeleton', sample }>
// for every hand-rolled anatomy occurrence.
export function scanForHandrolledAnatomy(text) {
  const lines = text.split('\n');
  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    // Clause 1: raw HR tag
    if (RX_HR_TAG.test(ln)) {
      const m = ln.match(RX_HR_TAG);
      hits.push({ line: i + 1, kind: 'hr', sample: m ? m[0] : '<hr' });
      // Fall through to also check clause 2 on the same line
    }
    // Clause 2: className with animate-pulse but no lp-skeleton
    RX_CLASSNAME.lastIndex = 0;
    let cm;
    while ((cm = RX_CLASSNAME.exec(ln)) !== null) {
      const cls = (cm[1] ?? cm[2] ?? '').trim();
      if (!cls) continue;
      // Split into tokens (Tailwind classes are whitespace-separated). Skip
      // template-literal interpolation slots (${...}) — those are already
      // scanned by G-24c for the extractor-trap; here we only inspect the
      // literal segments.
      const clsPlain = cls.replace(/\$\{[^}]*\}/g, ' ');
      const tokens = clsPlain.split(/\s+/).filter(Boolean);
      const hasAnimatePulse = tokens.includes('animate-pulse');
      if (!hasAnimatePulse) continue;
      const hasLpSkeleton = tokens.includes('lp-skeleton');
      if (hasLpSkeleton) continue;
      hits.push({ line: i + 1, kind: 'skeleton', sample: 'animate-pulse' });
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
  for (const r of [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components')]) {
    try { if (statSync(r).isDirectory()) walkTsx(r, files); } catch {}
  }
  const hits = new Set();
  const detailsByLoc = new Map();
  for (const f of files) {
    let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
    const scanned = stripComments(raw);
    const found = scanForHandrolledAnatomy(scanned);
    if (found.length === 0) continue;
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    for (const h of found) {
      const loc = `${rel}:${h.line}`;
      hits.add(loc);
      if (!detailsByLoc.has(loc)) detailsByLoc.set(loc, []);
      detailsByLoc.get(loc).push(h);
    }
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-29 · pre-existing hand-rolled component-anatomy (hr / skeleton) · bootstrap = DR-14..DR-18 red map · DS-4 collapse target', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 fixes`);
  }
  if (newHits.length > 0) {
    console.error(`\n${TAG} FAIL · ${newHits.length} new hand-rolled component-anatomy hit(s):`);
    for (const h of newHits) {
      const details = detailsByLoc.get(h) || [];
      const summary = details.map((d) => `${d.kind}=${d.sample}`).join(', ');
      console.error(`  · ${h}  [${summary}]`);
    }
    console.error(`
${TAG} DR-14..DR-18: named components in L3 own the anatomy; consumers compose them.
Hand-rolled shapes proliferate as the "43 button variants" pathology.

Fix pattern:
  hr tag       → <Divider /> (candidate .lp-divider · pending L3 landing at DS-4 lô A)
  animate-pulse→ <div className="lp-skeleton …" /> (composes L3 .lp-skeleton anatomy)
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} file · 0 new · ${baseline.size} baseline`);
  process.exit(0);
}
