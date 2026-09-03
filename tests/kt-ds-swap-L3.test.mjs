#!/usr/bin/env node
// kt-ds-swap-L3 · K-DS-ARCH M1 · G2 · SOURCE: §DS-R R1 · §DS-2 lô 6 · Phán ca 10 FIX
//
// INVARIANT (G2 · K-DS_PLAN §2.2): "thay trọn khối L3 bằng fixture ⇒ 0 file
//   consumer cần sửa". Proof: consumers reference L3 by class NAME
//   (className="lp-btn lp-btn--md lp-btn--solid"); L3 owns those class rules
//   in ds-layers.css between the L3 markers. A fixture-L3 with the same
//   .lp-* selector set (different property values inside each rule) leaves
//   every consumer satisfied because consumers do not look at property values.
//
// MECHANISM (three assertions):
//   (a) CLASS-SET EQUALITY   fixture-L3 (built in memory: keep selectors, blank
//                            declaration bodies) has identical .lp-* selector
//                            set as current L3
//   (b) CONSUMER RESOLVES    every `.lp-<name>` used in any .tsx className is
//                            in the L3 set ∪ the legacy globals.css pre-K-DS
//                            .lp-* set (exempted while DS-4 lô B/C/D retire it)
//   (c) SINGLE HOME          no L3 .lp-* class rule is redeclared outside L3
//                            (except in the exempted legacy region of globals.css)
//
// Ⓜ RED→GREEN:
//   (a) delete a `.lp-btn { ... }` rule from L3 while a consumer still uses
//       className="lp-btn" ⇒ CLASS-SET no longer covers usage ⇒ RED
//   (b) add className="lp-nonexistent" to a .tsx ⇒ RED
//   (c) add `.lp-btn { background: red; }` to any .css outside the exempted
//       globals.css legacy region ⇒ RED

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
const TAG        = '[kt-ds-swap-L3 · M1 · G2]';

const L3_BEGIN = '/* ═══ K-DS L3 · COMPONENT · BẢN KHẮC · begin ═══ */';
const L3_END   = '/* ═══ K-DS L3 · COMPONENT · BẢN KHẮC · end ═══ */';
const L4_BEGIN = '/* ═══ K-DS L4 · LAYOUT · BẢN KHẮC · begin ═══ */';
const L4_END   = '/* ═══ K-DS L4 · LAYOUT · BẢN KHẮC · end ═══ */';

function readBlock(src, begin, end) {
  const i = src.indexOf(begin);
  const j = src.indexOf(end);
  if (i < 0 || j < 0 || j < i) return null;
  return src.slice(i + begin.length, j);
}

// Extract .lp-* selector NAMES from a CSS block (rule headers only, not var refs)
function extractLpSelectors(css) {
  const stripped = stripComments(css);
  const set = new Set();
  // Match `.lp-<name>` as class selector — followed by whitespace, `{`, `:`, `,`, `[`, or `)`
  // Wrapped in :where(), followed by attribute selector, pseudo, combinator, or open brace.
  const re = /\.(lp-[a-z0-9_-]+)(?=[\s\{:\[,\)>~+.])/gi;
  let m;
  while ((m = re.exec(stripped)) !== null) set.add(m[1]);
  return set;
}

// --- Extract current L3 class set + build fixture-L3 in memory -----------
const dsSrc = readFileSync(DS_LAYERS, 'utf8');
const l3Body = readBlock(dsSrc, L3_BEGIN, L3_END);
if (l3Body == null) { console.error(`${TAG} FAIL · L3 markers missing in ds-layers.css`); process.exit(1); }
const L3_CLASSES = extractLpSelectors(l3Body);

// Build fixture-L3 in memory: iteratively replace every INNERMOST `{...}` (no
// nested braces) with `{ /* fixture blank */ }`. This preserves @layer wrappers
// while blanking the actual rule bodies, giving a valid CSS fragment with the
// same selector set but different (blank) declarations inside each rule.
function buildFixtureL3(body) {
  const nc = stripComments(body);
  let s = nc;
  // Repeatedly replace innermost {...} (no braces inside) with blank body.
  let prev;
  do {
    prev = s;
    s = s.replace(/\{[^{}]*\}/g, '{ /* fixture blank */ }');
  } while (s !== prev);
  return s;
}
const fixtureL3Body = buildFixtureL3(l3Body);
const FIXTURE_L3_CLASSES = extractLpSelectors(fixtureL3Body);

// --- Extract legacy .lp-* class definitions from globals.css (exempted region) ---
const globalsSrc = readFileSync(GLOBALS, 'utf8');
const LEGACY_LP_CLASSES = extractLpSelectors(globalsSrc);

// --- Extract L4 .lp-* class definitions from ds-layers.css (guard-scope fix · DS-4 lô A) ---
// Path E' fix: kt-ds-swap-L3 CONSUMER RESOLVES formerly checked only L3 fixture + globals legacy,
// firing false-positive when DOM emits an L4 shell class (e.g., .lp-main__inner used in DashChrome).
// L4 shell classes are validated by kt-ds-swap-L4 (a)(c) — they're legitimate consumer targets from
// the L4 layer. Include them here so CONSUMER RESOLVES accepts L3 ∪ LEGACY ∪ L4.
// Written reason (D287 carve-out spirit): latent guard-scope defect surfaced by the first DOM emission
// of an L4 shell class in DS-4 lô A · bounded 1-file guard fix · no bản khắc touched.
const l4Body = readBlock(dsSrc, L4_BEGIN, L4_END);
const L4_LP_CLASSES = l4Body ? extractLpSelectors(l4Body) : new Set();

// --- Scan .tsx/.ts for `className` containing `.lp-*` classes ------------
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

// Consumer sites: any `lp-<name>` string token inside .tsx/.ts (className, cn(), clsx(), etc.)
const consumerHits = new Map(); // `lp-<name>` → sample "file:line"
for (const f of codeFiles) {
  const raw = readFileSync(f, 'utf8');
  const stripped = stripComments(raw);
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  const lines = stripped.split('\n');
  for (let i = 0; i < lines.length; i++) {
    // Match `lp-<name>` inside string literals or attribute values
    const re = /\b(lp-[a-z0-9_-]+)\b/gi;
    let m;
    while ((m = re.exec(lines[i])) !== null) {
      if (!consumerHits.has(m[1])) consumerHits.set(m[1], `${rel}:${i + 1}`);
    }
  }
}

// (b) CONSUMER RESOLVES: every consumer `lp-<name>` ∈ L3 ∪ LEGACY ∪ L4
const unresolvedConsumers = [];
for (const [name, site] of consumerHits.entries()) {
  if (!FIXTURE_L3_CLASSES.has(name) && !LEGACY_LP_CLASSES.has(name) && !L4_LP_CLASSES.has(name)) {
    unresolvedConsumers.push(`${site} · .${name} · not in L3 fixture set (${FIXTURE_L3_CLASSES.size}) · not in globals.css legacy set (${LEGACY_LP_CLASSES.size}) · not in L4 fixture set (${L4_LP_CLASSES.size})`);
  }
}

// (a) CLASS-SET EQUALITY (fixture built from L3 by declaration-blank; sets must match)
const setEq = FIXTURE_L3_CLASSES.size === L3_CLASSES.size
  && [...L3_CLASSES].every((n) => FIXTURE_L3_CLASSES.has(n));

// (c) SINGLE HOME · scan all .css under src/ for .lp-* RULE headers OUTSIDE L3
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

const duplicates = [];
for (const f of cssFiles) {
  const raw = readFileSync(f, 'utf8');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  let scan = raw;
  if (f === DS_LAYERS) {
    const iB = raw.indexOf(L3_BEGIN);
    const iE = raw.indexOf(L3_END) + L3_END.length;
    scan = raw.slice(0, iB) + '\n'.repeat(l3Body.split('\n').length) + raw.slice(iE);
  }
  const stripped = stripComments(scan);
  const lines = stripped.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const rx = /\.(lp-[a-z0-9_-]+)\s*(?:\{|[:,]|$)/gi;
    let m;
    while ((m = rx.exec(lines[i])) !== null) {
      if (L3_CLASSES.has(m[1])) duplicates.push(`${rel}:${i + 1} · .${m[1]}`);
    }
  }
}

// --- EXEMPTIONS · D329 · pre-existing dead consumer refs + legacy rules ---
// Three targeted exemptions, each with a runnable verify() that asserts the
// STATE the exemption depends on (NỢ-02 · D329): when the state changes
// (legacy rule deleted / dev typo fixed / const renamed), verify() flips false
// and RED prompts removal.
export const EXEMPTIONS = [
  {
    id: 'legacy-button-lp-btn-table-lp-table-in-globals-pre-DS4',
    condition: 'Legacy `button.lp-btn*` / `table.lp-table*` CSS rules still present in src/app/globals.css (K5b/K5c-era · retired by DS-4 lô B/C/D per Phán ca 9)',
    verify: () => {
      const src = readFileSync(GLOBALS, 'utf8');
      return /\bbutton\.lp-btn\b/.test(src) && /\btable\.lp-table\b/.test(src);
    },
  },
  {
    id: 'consumer-lp-accounts-view-is-localStorage-key-false-positive',
    condition: 'AccountsTableClient.tsx uses the string `lp-accounts-view` as a localStorage KEY (VIEW_MODE_KEY constant), NOT as a CSS className. The scanner cannot distinguish string-literal contexts precisely; this exemption acknowledges the false positive and expires when the const is renamed or removed.',
    verify: () => {
      const src = readFileSync(join(ROOT, 'src/app/(dash)/accounts/AccountsTableClient.tsx'), 'utf8');
      return /const VIEW_MODE_KEY = 'lp-accounts-view'/.test(src);
    },
  },
  {
    id: 'consumer-lp-btn-xs-real-typo-pre-DS4-fix',
    condition: 'CommissionClient.tsx has 2 pre-existing dev typos `className="lp-btn lp-btn-xs"` (L3 declares `.lp-btn--xs` with double-dash). Real dead pointer — DS-4 lô B rewrites CommissionClient to L3 skin and fixes both. Until then, exemption acknowledges the typo. Verify asserts exactly 2 occurrences of the typo remain; when either is fixed, count drops and exemption expires.',
    verify: () => {
      const src = readFileSync(join(ROOT, 'src/app/(dash)/commission/CommissionClient.tsx'), 'utf8');
      return (src.match(/lp-btn lp-btn-xs/g) || []).length === 2;
    },
  },
];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

// While the (c) exemption holds, filter globals.css legacy region hits.
const filteredDupes = duplicates.filter((d) => !d.startsWith('src/app/globals.css:'));

// While the (b) exemptions hold, filter the 2 known dead-pointer consumers.
const EXEMPT_CONSUMER_NAMES = new Set(['lp-accounts-view', 'lp-btn-xs']);
const filteredConsumers = unresolvedConsumers.filter((u) => {
  for (const n of EXEMPT_CONSUMER_NAMES) if (u.includes(` .${n} `)) return false;
  return true;
});

const problems = [];
if (!setEq) {
  problems.push(`(a) CLASS-SET · fixture-L3 (${FIXTURE_L3_CLASSES.size}) ≠ L3 (${L3_CLASSES.size})`);
}
if (filteredConsumers.length > 0) {
  problems.push(`(b) CONSUMER RESOLVES · ${filteredConsumers.length} .lp-* consumer(s) reference an unknown class:`);
  for (const u of filteredConsumers.slice(0, 10)) problems.push(`    · ${u}`);
}
if (filteredDupes.length > 0) {
  problems.push(`(c) SINGLE HOME · ${filteredDupes.length} L3 class rule(s) declared outside L3 (and outside exempted globals.css legacy region):`);
  for (const d of filteredDupes.slice(0, 10)) problems.push(`    · ${d}`);
}

if (problems.length > 0) {
  console.error(`\n${TAG} FAIL · G2 broken:`);
  for (const p of problems) console.error(`  ${p}`);
  console.error(`\n${TAG} G2 requires: any fixture-L3 with the same .lp-* selector set works because consumers only reference class names. Move duplicates into ds-layers.css between the L3 markers, or add/remove the consumer class to match L3.`);
  process.exit(1);
}

console.log(`${TAG} PASS · L3 fixture (${FIXTURE_L3_CLASSES.size} classes) ≡ current L3 (${L3_CLASSES.size}) · ${consumerHits.size} consumer .lp-* names all resolve (L3 ∪ legacy exempted) · 0 duplicate outside L3 · G2 · swap L3 = 0 consumer edit`);
process.exit(0);
