#!/usr/bin/env node
// kt-ds-swap-L4 · K-DS-ARCH M1 · G3 · SOURCE: §DS-R R1 · §DS-2 lô 6
//
// INVARIANT (G3): "đổi BỐ CỤC → sửa L4 → 0 file route"
//   Every layout artefact — the three L4 breakpoints (max-width: 767.95px ·
//   min-width: 768px · min-width: 768px and max-width: 1023.95px) AND the
//   shell class rules (.lp-shell · .lp-shell[data-drawer=collapsed] ·
//   .lp-main · .lp-main__inner · .lp-rail · .lp-drawer · .lp-dock plus the
//   [data-surface=...] variants) — lives inside the L4 block in
//   src/styles/ds-layers.css between `K-DS L4 · begin/end` markers.
//   Swapping L4 → 0 route file change.
//
// MECHANISM: assert (a) each L4 breakpoint media query is declared 0 times
// outside the L4 block, AND (b) each layout-shell class rule is declared
// 0 times outside L4. Legacy `.gag-*` shell rules in globals.css (die at
// DS-4 lô A per Phán ca 9) are allowed by an exemption whose verify()
// asserts the 3 LEGACY tags still sit in globals.css.
//
// Ⓜ RED→GREEN: add `@media (max-width: 767.95px) { .foo {} }` anywhere
// outside L4 ⇒ RED. Remove ⇒ GREEN.

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);
const ROOT       = join(__dirname, '..');
const DS_LAYERS  = join(ROOT, 'src', 'styles', 'ds-layers.css');
const GLOBALS    = join(ROOT, 'src', 'app', 'globals.css');
const TAG        = '[kt-ds-swap-L4 · M1 · G3]';

const L4_BEGIN = '/* ═══ K-DS L4 · LAYOUT · BẢN KHẮC · begin ═══ */';
const L4_END   = '/* ═══ K-DS L4 · LAYOUT · BẢN KHẮC · end ═══ */';

// L4-defined breakpoints (regex on the stripped source · directive-only).
const L4_BREAKPOINTS = [
  /@media\s*\(\s*max-width:\s*767\.95px\s*\)/,
  /@media\s*\(\s*min-width:\s*768px\s*\)(?!\s*and)/,
  /@media\s*\(\s*min-width:\s*768px\s*\)\s*and\s*\(\s*max-width:\s*1023\.95px\s*\)/,
];
// L4-defined shell classes.
const L4_LAYOUT_CLASSES = ['lp-shell', 'lp-main', 'lp-main__inner', 'lp-rail', 'lp-drawer', 'lp-dock'];

const dsSrc = readFileSync(DS_LAYERS, 'utf8');
const l4Start = dsSrc.indexOf(L4_BEGIN);
const l4End   = dsSrc.indexOf(L4_END);
if (l4Start < 0 || l4End < 0) {
  console.error(`${TAG} FAIL · L4 markers missing in src/styles/ds-layers.css`);
  process.exit(1);
}
const l4Body = dsSrc.slice(l4Start + L4_BEGIN.length, l4End);

// --- Scan .css files under src/ for L4-defined patterns OUTSIDE L4 -------
const CSS_ROOTS = [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components'), join(ROOT, 'src', 'styles')];
const cssFiles = [];
function walk(dir) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (extname(name) === '.css') cssFiles.push(p);
  }
}
for (const r of CSS_ROOTS) walk(r);

const breakpointDuplicates = [];
const classDuplicates = [];
for (const f of cssFiles) {
  const raw = readFileSync(f, 'utf8');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  let scan = raw;
  if (f === DS_LAYERS) {
    scan = raw.slice(0, l4Start) + '\n'.repeat(l4Body.split('\n').length + 2) + raw.slice(l4End + L4_END.length);
  }
  const stripped = stripComments(scan);
  const lines = stripped.split('\n');
  for (let i = 0; i < lines.length; i++) {
    for (const rx of L4_BREAKPOINTS) {
      if (rx.test(lines[i])) breakpointDuplicates.push(`${rel}:${i + 1} · ${lines[i].trim().slice(0, 80)}`);
    }
    for (const cls of L4_LAYOUT_CLASSES) {
      // Rule header for the class: `.lp-shell {`, `.lp-shell[data-...`, `.lp-shell:...`, `.lp-shell,`, `:where(.lp-shell)`.
      const rx = new RegExp(`(?::where\\(\\s*)?\\.${cls}(?=[\\s\\{:\\[,\\)])`);
      if (rx.test(lines[i])) classDuplicates.push(`${rel}:${i + 1} · .${cls}`);
    }
  }
}

// --- EXEMPTIONS · legacy .gag-* shell + 3 LEGACY tags in globals.css -----
// Phán ca 9 · LÔ 4-FIX + LÔ 5: the 3 legacy @media/max-width rules in globals.css
// (@media (max-width: 767px), @media (max-width: 900px), .gag-main-inner max-width:1400px)
// carry `/* LEGACY · chết ở DS-4 lô A cùng .gag-* (phán ca 9) */` tags and DIE at DS-4 lô A.
// Those legacy rules use DIFFERENT breakpoint values (767 vs 767.95, 900 vs 1023.95), so
// they naturally do NOT match the L4 regex above and are not counted here.
// The legacy `.gag-shell`/`.gag-drawer`/`.gag-main` selectors also do not match L4 class
// names. This exemption is purely evidentiary — it asserts the 3 LEGACY tags remain in
// place so that when DS-4 lô A removes them, this test's expectation profile shifts too.
export const EXEMPTIONS = [
  {
    id: 'legacy-3-tags-in-globals-pre-DS4',
    condition: '3 LEGACY tags in globals.css mark the 3 pre-K-DS shell rules that die at DS-4 lô A cùng .gag-* → .lp-* (phán ca 9)',
    verify: () => {
      const src = readFileSync(GLOBALS, 'utf8');
      const tag = '/* LEGACY · chết ở DS-4 lô A cùng .gag-* (phán ca 9) */';
      let n = 0, idx = 0;
      while ((idx = src.indexOf(tag, idx)) !== -1) { n++; idx += tag.length; }
      return n === 3;
    },
  },
];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

if (breakpointDuplicates.length > 0 || classDuplicates.length > 0) {
  if (breakpointDuplicates.length > 0) {
    console.error(`\n${TAG} FAIL · ${breakpointDuplicates.length} L4 breakpoint(s) declared outside L4 (G3 broken):`);
    for (const d of breakpointDuplicates.slice(0, 10)) console.error(`  · ${d}`);
  }
  if (classDuplicates.length > 0) {
    console.error(`\n${TAG} FAIL · ${classDuplicates.length} L4 layout class rule(s) declared outside L4 (G3 broken):`);
    for (const d of classDuplicates.slice(0, 10)) console.error(`  · ${d}`);
  }
  console.error(`\n${TAG} L4 is the SOLE home of layout breakpoints and shell class rules. Move the duplicate into ds-layers.css between the L4 markers.`);
  process.exit(1);
}

console.log(`${TAG} PASS · L4 owns 3 breakpoints + ${L4_LAYOUT_CLASSES.length} shell classes · 0 duplicate outside L4 (3 LEGACY-tagged rules exempted pre-DS-4 · G3 · swap L4 = 0 route edit)`);
process.exit(0);
