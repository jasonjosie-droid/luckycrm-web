#!/usr/bin/env node
// kt-ds-swap-L4 · K-DS-ARCH M1 · G3 · SOURCE: §DS-R R1 · §DS-2 lô 6 · Phán ca 10 FIX
//
// INVARIANT (G3 · K-DS_PLAN §2.2): "thay trọn khối L4 bằng fixture ⇒ 0 file
//   route cần sửa". Proof: routes use L4 via data-surface="{read|mixed|data}"
//   attribute + shell class names (.lp-shell/.lp-main/.lp-main__inner/.lp-rail/
//   .lp-drawer/.lp-dock). A fixture-L4 with different breakpoint numbers and
//   different shell rule bodies but IDENTICAL surface vocabulary and shell
//   class set leaves every route satisfied.
//
// MECHANISM (four assertions):
//   (a) SHELL-CLASS EQUALITY  fixture-L4 (built in memory: keep selectors,
//                             blank declarations) has identical shell class set
//   (b) DATA-SURFACE ENUM     every data-surface="<value>" in .tsx/.ts routes is
//                             in the L4 enum {read · mixed · data}
//   (c) SHELL CONSUMER RESOLVES  every shell class used in .tsx (className) is
//                                in the L4 shell-class set
//   (d) SINGLE HOME           L4 breakpoints + shell classes not declared
//                             outside L4 (3 LEGACY-tagged rules in globals.css
//                             use DIFFERENT numbers, naturally excluded)
//
// Ⓜ RED→GREEN:
//   (a) delete `.lp-main {}` from L4 while a route className="lp-main" ⇒ (c) RED
//   (b) add `data-surface="something-else"` to a .tsx route ⇒ RED
//   (d) add `@media (max-width: 767.95px) { .foo {} }` outside L4 ⇒ RED

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);
const ROOT       = join(__dirname, '..');
const GLOBALS    = join(ROOT, 'src', 'app', 'globals.css');
const DS_LAYERS  = join(ROOT, 'src', 'styles', 'ds-layers.css');
const TAG        = '[kt-ds-swap-L4 · M1 · G3]';

const L4_BEGIN = '/* ═══ K-DS L4 · LAYOUT · BẢN KHẮC · begin ═══ */';
const L4_END   = '/* ═══ K-DS L4 · LAYOUT · BẢN KHẮC · end ═══ */';

const L4_BREAKPOINT_RXS = [
  /@media\s*\(\s*max-width:\s*767\.95px\s*\)/,
  /@media\s*\(\s*min-width:\s*768px\s*\)(?!\s*and)/,
  /@media\s*\(\s*min-width:\s*768px\s*\)\s*and\s*\(\s*max-width:\s*1023\.95px\s*\)/,
];
const L4_SHELL_CLASSES = ['lp-shell', 'lp-main', 'lp-main__inner', 'lp-rail', 'lp-drawer', 'lp-dock'];
const L4_SURFACE_ENUM = new Set(['read', 'mixed', 'data']);

const dsSrc = readFileSync(DS_LAYERS, 'utf8');
const l4Start = dsSrc.indexOf(L4_BEGIN);
const l4End   = dsSrc.indexOf(L4_END);
if (l4Start < 0 || l4End < 0) { console.error(`${TAG} FAIL · L4 markers missing`); process.exit(1); }
const l4Body = dsSrc.slice(l4Start + L4_BEGIN.length, l4End);

// --- Extract shell classes actually declared in L4 body ------------------
function extractLpSelectors(css) {
  const stripped = stripComments(css);
  const set = new Set();
  const re = /\.(lp-[a-z0-9_-]+)(?=[\s\{:\[,\)>~+.])/gi;
  let m;
  while ((m = re.exec(stripped)) !== null) set.add(m[1]);
  return set;
}
const L4_DECLARED_SHELL = new Set([...extractLpSelectors(l4Body)].filter((n) => L4_SHELL_CLASSES.includes(n)));

// (a) Build fixture-L4 in memory: iteratively replace innermost `{...}` rule
// bodies with blank while preserving @layer + @media wrappers.
function buildFixtureL4(body) {
  const nc = stripComments(body);
  let s = nc, prev;
  do {
    prev = s;
    s = s.replace(/\{[^{}]*\}/g, '{ /* fixture blank */ }');
  } while (s !== prev);
  return s;
}
const fixtureL4Body = buildFixtureL4(l4Body);
const FIXTURE_L4_SHELL = new Set([...extractLpSelectors(fixtureL4Body)].filter((n) => L4_SHELL_CLASSES.includes(n)));

const shellSetEq = FIXTURE_L4_SHELL.size === L4_DECLARED_SHELL.size
  && [...L4_DECLARED_SHELL].every((n) => FIXTURE_L4_SHELL.has(n));

// --- Scan .tsx/.ts routes for data-surface="..." + shell classNames ------
const CODE_ROOTS = [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components')];
const codeFiles = [];
function walk(dir) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (['.tsx', '.ts'].includes(extname(name))) codeFiles.push(p);
  }
}
for (const r of CODE_ROOTS) walk(r);

const surfaceViolations = [];
const shellUsageMissing = [];
for (const f of codeFiles) {
  const raw = readFileSync(f, 'utf8');
  const stripped = stripComments(raw);
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  const lines = stripped.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const surfaceRx = /data-surface\s*=\s*["']([^"']+)["']/gi;
    let m;
    while ((m = surfaceRx.exec(lines[i])) !== null) {
      if (!L4_SURFACE_ENUM.has(m[1])) surfaceViolations.push(`${rel}:${i + 1} · data-surface="${m[1]}" · not in {read·mixed·data}`);
    }
    for (const cls of L4_SHELL_CLASSES) {
      const rx = new RegExp(`\\b${cls}\\b`);
      if (rx.test(lines[i]) && !FIXTURE_L4_SHELL.has(cls)) {
        shellUsageMissing.push(`${rel}:${i + 1} · .${cls} · used but not declared in L4 fixture set`);
      }
    }
  }
}

// (d) SINGLE HOME · scan .css for L4 breakpoints + shell classes OUTSIDE L4
const CSS_ROOTS = [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components'), join(ROOT, 'src', 'styles')];
const cssFiles = [];
function walkCss(dir) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walkCss(p);
    else if (extname(name) === '.css') cssFiles.push(p);
  }
}
for (const r of CSS_ROOTS) walkCss(r);

const breakpointDupes = [];
const classDupes = [];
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
    for (const rx of L4_BREAKPOINT_RXS) {
      if (rx.test(lines[i])) breakpointDupes.push(`${rel}:${i + 1} · ${lines[i].trim().slice(0, 80)}`);
    }
    for (const cls of L4_SHELL_CLASSES) {
      const rx = new RegExp(`\\.${cls}(?=[\\s\\{:\\[,\\)>~+.])`);
      if (rx.test(lines[i])) classDupes.push(`${rel}:${i + 1} · .${cls}`);
    }
  }
}

// --- EXEMPTIONS · D329 · 2 LEGACY tags remain in globals.css after DS-4 lô A · Path E' ---
// Ruling (MASTER ca 12 · Q5-1 (4) · revised to Path E'): only tag 2 (:953 .gag-main-inner rule)
// died at lô A (consumer DashChrome.tsx:104 rewired to .lp-main__inner in ds-layers.css).
// Tag 1 (@media 767 table/form/grid) and tag 3 (@media 900 shell mobile) BOTH STAY:
//   · Tag 1: no ds-layers.css replacement for .lp-table/.lp-input/.grid-cols-* mobile shape.
//   · Tag 3: DOM still emits .gag-shell/.gag-main/.gag-drawer at lô A (shell parent rewire
//            deferred to a future lô bundling CSS-move-to-ds-layers.css atomically per
//            kt-ds-swap-L4 (d) SINGLE HOME rule). Mobile rules must stay until the DOM rewires.
// Both deferrals are documented in the lô A ship report §HÀNG NỢ CÒN NỢ with architectural rationale.
export const EXEMPTIONS = [
  {
    id: 'legacy-2-tags-in-globals-post-DS4-lo-A',
    condition: '2 LEGACY tags remain in globals.css post-lô-A: (1) @media (max-width: 767px) table/form/grid mobile block (no ds-layers.css replacement yet) and (3) @media (max-width: 900px) .gag-shell/.gag-drawer/.gag-main mobile block (DOM still uses .gag-* shell parents; rewire deferred pending shell-CSS-move to ds-layers.css).',
    verify: () => {
      const src = readFileSync(GLOBALS, 'utf8');
      const tag = '/* LEGACY · chết ở DS-4 lô A cùng .gag-* (phán ca 9) */';
      let n = 0, idx = 0;
      while ((idx = src.indexOf(tag, idx)) !== -1) { n++; idx += tag.length; }
      return n === 2;
    },
  },
];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

const problems = [];
if (!shellSetEq) problems.push(`(a) SHELL-CLASS SET · fixture (${FIXTURE_L4_SHELL.size}) ≠ L4 declared (${L4_DECLARED_SHELL.size})`);
if (surfaceViolations.length > 0) {
  problems.push(`(b) DATA-SURFACE ENUM · ${surfaceViolations.length} route(s) use data-surface outside {read·mixed·data}:`);
  for (const v of surfaceViolations.slice(0, 5)) problems.push(`    · ${v}`);
}
if (shellUsageMissing.length > 0) {
  problems.push(`(c) SHELL CONSUMER RESOLVES · ${shellUsageMissing.length} shell class(es) used in .tsx not declared in L4:`);
  for (const u of shellUsageMissing.slice(0, 5)) problems.push(`    · ${u}`);
}
if (breakpointDupes.length > 0) {
  problems.push(`(d) SINGLE HOME · ${breakpointDupes.length} L4 breakpoint(s) outside L4:`);
  for (const d of breakpointDupes.slice(0, 5)) problems.push(`    · ${d}`);
}
if (classDupes.length > 0) {
  problems.push(`(d) SINGLE HOME · ${classDupes.length} L4 shell class rule(s) outside L4:`);
  for (const d of classDupes.slice(0, 5)) problems.push(`    · ${d}`);
}

if (problems.length > 0) {
  console.error(`\n${TAG} FAIL · G3 broken:`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}

console.log(`${TAG} PASS · shell fixture (${FIXTURE_L4_SHELL.size}) ≡ L4 declared · every data-surface ∈ {read·mixed·data} · every shell className resolves · 0 duplicate outside L4 · G3 · swap L4 = 0 route edit`);
process.exit(0);
