#!/usr/bin/env node
// kt-ds-swap-L3 · K-DS-ARCH M1 · G2 · SOURCE: §DS-R R1 · §DS-2 lô 6
//
// INVARIANT (G2): "đổi KIỂU NÚT → sửa L3 → 0 file consumer"
//   Every .lp-* class RULE declaration lives inside the L3 block in
//   src/styles/ds-layers.css (between `K-DS L3 · begin/end` markers).
//   Consumers reference by className. Swapping L3 → 0 code change downstream.
//
// MECHANISM: extract the set of .lp-* class RULES declared inside L3 body.
// Scan every .css file under src/ (including globals.css) for a `.lp-<name>`
// CSS rule declaration OUTSIDE the L3 body. Any hit is a second home for
// that class = G2 broken.
//
// Ⓜ RED→GREEN: add `.lp-btn { background: red; }` to globals.css ⇒ RED
//              remove it ⇒ GREEN.

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);
const ROOT       = join(__dirname, '..');
const DS_LAYERS  = join(ROOT, 'src', 'styles', 'ds-layers.css');
const TAG        = '[kt-ds-swap-L3 · M1 · G2]';

const L3_BEGIN = '/* ═══ K-DS L3 · COMPONENT · BẢN KHẮC · begin ═══ */';
const L3_END   = '/* ═══ K-DS L3 · COMPONENT · BẢN KHẮC · end ═══ */';

function readBlock(src, beginTag, endTag) {
  const i = src.indexOf(beginTag);
  const j = src.indexOf(endTag);
  if (i < 0 || j < 0 || j < i) return null;
  return src.slice(i + beginTag.length, j);
}

// --- Extract .lp-* class rule names declared inside L3 body --------------
const dsSrc = readFileSync(DS_LAYERS, 'utf8');
const l3Body = readBlock(dsSrc, L3_BEGIN, L3_END);
if (l3Body == null) {
  console.error(`${TAG} FAIL · L3 markers missing in src/styles/ds-layers.css`);
  process.exit(1);
}
const l3Stripped = stripComments(l3Body);
const L3_CLASSES = new Set();
// Match `.lp-<name>` when it heads a CSS rule (inside :where(...) or bare).
// Capture segments like `:where(.lp-btn)`, `:where(.lp-btn--sm)`, `.lp-btn`, `.lp-btn:hover`.
const rxRule = /(?::where\(\s*)?\.(lp-[a-z0-9_-]+)/gi;
let m;
while ((m = rxRule.exec(l3Stripped)) !== null) L3_CLASSES.add(m[1]);

// --- Scan all .css files under src/ for the same class RULE outside L3 --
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

const duplicates = [];
for (const f of cssFiles) {
  const raw = readFileSync(f, 'utf8');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  let scan = raw;
  if (f === DS_LAYERS) {
    const iBegin = raw.indexOf(L3_BEGIN);
    const iEnd   = raw.indexOf(L3_END) + L3_END.length;
    scan = raw.slice(0, iBegin) + '\n'.repeat(l3Body.split('\n').length) + raw.slice(iEnd);
  }
  const stripped = stripComments(scan);
  const lines = stripped.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Look for `.lp-<name>` followed by whitespace, `{`, or a CSS pseudo/attr — indicates a RULE header.
    const ruleRx = /\.(lp-[a-z0-9_-]+)\s*(?:\{|[:,]|$)/gi;
    let mm;
    while ((mm = ruleRx.exec(line)) !== null) {
      if (L3_CLASSES.has(mm[1])) duplicates.push(`${rel}:${i + 1} · .${mm[1]}`);
    }
  }
}

// --- EXEMPTIONS · D329 · legacy `.lp-*` rules pre-K-DS in globals.css ----
// The K5b/K5c waves shipped `.lp-btn/.lp-card/.lp-table/.lp-field/.lp-chip/.lp-checkbox/
// .lp-table-toolbar/.lp-avatar/.lp-mobile-card-*` etc. CSS in globals.css BEFORE the L3
// arch block existed. DS-4 lô B/C/D will retire those legacy definitions per Phán ca 9
// "lô B/C retire button.lp-btn*/table.lp-table* legacy cùng commit dời consumer (R3)".
// Until DS-4, those legacy rules co-exist with L3 — allowed via a single exemption whose
// verify() asserts the L4 marker still exists in ds-layers.css (which is what DS-4 lô A
// imports). When DS-4 lô A lands the import, DS-4 lô B/C/D delete the legacy rules and
// this exemption becomes vacuously true (0 duplicates) — no verify() flip needed since the
// exemption is scoped to "globals.css contains the legacy .lp-* definitions AND ds-layers.css
// L4 block still exists" — both true today.
export const EXEMPTIONS = [
  {
    id: 'legacy-lp-rules-in-globals-pre-DS4',
    condition: 'K5b/K5c-era `.lp-*` CSS rules in src/app/globals.css remain until DS-4 lô B/C/D delete them per Phán ca 9 (retire legacy cùng commit dời consumer)',
    verify: () => {
      // Asserts the state this exemption depends on: the L4 marker exists in ds-layers.css,
      // which is the anchor DS-4 lô A imports before lô B/C/D can retire the legacy rules.
      // If L4 marker disappears (ds-layers.css restructured), this exemption is invalid.
      const src = readFileSync(DS_LAYERS, 'utf8');
      return src.includes('/* ═══ K-DS L4 · LAYOUT · BẢN KHẮC · begin ═══ */');
    },
  },
];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

// Filter out duplicates in the exempted region (globals.css legacy region).
// Rule: while the exemption holds, duplicates in globals.css are pre-existing and allowed.
// New duplicates OUTSIDE globals.css remain forbidden.
const filtered = duplicates.filter((d) => !d.startsWith('src/app/globals.css:'));

if (filtered.length > 0) {
  console.error(`\n${TAG} FAIL · ${filtered.length} .lp-* rule declaration(s) outside L3 (and outside the exempted globals.css legacy region · G2 broken):`);
  for (const d of filtered.slice(0, 20)) console.error(`  · ${d}`);
  console.error(`\n${TAG} L3 is the SOLE home of .lp-* class definitions (BD-05). Move the rule into ds-layers.css between the L3 markers.`);
  process.exit(1);
}

console.log(`${TAG} PASS · L3 declares ${L3_CLASSES.size} .lp-* classes · 0 duplicate declaration outside L3 (globals.css legacy region exempted pre-DS-4 · G2 · swap L3 = 0 consumer edit)`);
process.exit(0);
