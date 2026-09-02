#!/usr/bin/env node
// kt-ds-g20-component-l1-color · K-DS-GUARD (NGƯỠNG) · G-20
//
// SOURCE: §DS-3 BỔ SUNG G-20 · BD-02 (component đọc thẳng tầng 1 CHO MÀU · non-color axes hợp lệ)
//        · K-DS_EXECUTOR "Phán ca 9 · LÔ 0-S" (guard order: G-20 · G-22 · G-22b · ...)
//
// LUẬT (G-20): a .tsx/.ts file MUST NOT read a Tier-1 COLOR token via `var(--...)`.
// This guard is ONE HALF of BD-02/BD-03 enforcement — it catches L1 colour reads
// only. Per K-DS_PLAN §2.1 BD-03: components take colour from an L3 component
// class (`.lp-*` + `data-palette=…`), NEVER from `var(--L1)` — and NOT from
// `var(--L2)` either. An L2 alias like `--action` or `--surface-raised` is NOT
// a valid fix for a G-20 hit; migrating an L1 read to an L2 read still violates
// BD-03. The proper fix is to drop `style={{ … var(--…) … }}` and use the L3
// class (which internally reads L2 · which internally reads L1 · single chain).
// Non-color L1 axes (--sp-* · --type-* · --radius-* · --motion-* · --ease-* ·
// --z-* · --bp-* · --font-* · --lh-* · --ls-* · --ctl-* · --sel-* · --shadow-panel
// · --weight-*) ARE LEGIT for components — those are the structural axes that
// components rightly compose via inline style or Tailwind arbitrary values.
//
// Coverage note: L2-read violations (--action · --fg · --bg · --border ·
// --status-* · --badge-* · --surface-raised · --text-primary · --chrome-* ·
// --drawer-* · legacy business tokens · --n-*) are a SEPARATE guard scope —
// a second-tier G-20 (or G-20b) whose bootstrap baseline is the BD-03 red map.
// That guard is STOP+notify-pending on MASTER's ruling; the four-family
// var(--…) count is being computed for correction 2 · report #2.
//
// Rationale (K-DS_PLAN R1 · G1 · G2): if components pin themselves to L1 raw
// palette (e.g. --accent-700), swapping the theme (edit L1) will NOT flow
// because consumers bypass the whole cascade. G-20 catches the L1 half; BD-03
// (via the pending L2/legacy-business guard) catches the L2 half. Together
// they enforce `G1 đổi THEME → sửa L1 → 0 file component` AND `G2 đổi KIỂU
// NÚT → sửa L3 → 0 file consumer`.
//
// L1 color token families (enumerated from globals.css section headers · L1 §1.1,
// §1.2, §1.3, §1.4, §1.14, §1.15, §1.16 · plus the Neutral gray palette declared
// after §1.16):
//   --ink-{1,2,3,4,line,hover,strong}         (§1.1 alpha ink primitives)
//   --c-<role>[-on]                            (§1.2 nền-mực pair primitives)
//   --accent-{50..900}                         (§1.3 orange scale)
//   --surface-{layout,container,elevated,sunken}  (§1.4 layered surfaces)
//   --{good,bad,warn,info}-{50..900}          (§1.14 state 4×10 tokens)
//   --raw-*                                    (§1.15 raw category hex)
//   --mix-*                                    (§1.16 mix primitives for color-mix state)
//   --n-{25..900}                              (Tailwind neutral gray palette)
//
// The reserved bare tokens `--ink` · `--surface` are L2 SEMANTIC ALIASES
// (globals.css: `--ink: var(--text-primary); --surface: var(--surface-raised);`)
// — components MAY use them (BD-02 explicitly allows L2). The regex `--ink\b`
// with the required suffix pattern (`-[1-4|line|hover|strong]`) never matches
// bare `--ink`.
//
// Ⓜ RED→GREEN:
//   RED   · chèn `style={{ color: 'var(--accent-500)' }}` into any .tsx
//         · run test → EXIT 1 with file:line
//   GREEN · replace with L2 alias · e.g. 'var(--action)' or 'var(--text-primary)' → EXIT 0
//
// Bootstrap baseline = the current L1-color-read hits (per phán "bootstrap
// baseline = DS-4 red map · không phải ratchet cho xanh"). DS-4 lô A/B/... will
// migrate each site to L2; baseline shrinks only.

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g20-component-l1-color.txt');
const TAG = '[kt-ds-g20-component-l1-color · G-20]';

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

// L1 color token name predicate. Every regex anchors at BOTH ends of the name
// so `--surface` (L2 alias) does NOT match `--surface-layout` and `--ink` does
// NOT match `--ink-1`.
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

// Extract every `var(--<name>[, <fallback>])` occurrence and check the name.
const RX_VAR = /var\(\s*(--[a-zA-Z][a-zA-Z0-9_-]*)/g;

const hits = new Set();
for (const f of files) {
  let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
  const scanned = stripComments(raw);
  const lines = scanned.split('\n');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let m;
    RX_VAR.lastIndex = 0;
    while ((m = RX_VAR.exec(line)) !== null) {
      if (isL1ColorToken(m[1])) {
        hits.add(`${rel}:${i + 1}`);
        break; // one hit per line is enough for ratchet
      }
    }
  }
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`);
  process.exit(1);
}

if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'G-20 · pre-existing .tsx/.ts reads of L1 color tokens (bootstrap = DS-4 red map · not ratchet-for-green)', { rootDir: ROOT });
  console.log(`${TAG} baseline written · ${n} entries`);
  process.exit(0);
}
const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
if (fixed.length > 0) {
  console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 fixes`);
}
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new L1-color read in .tsx/.ts outside baseline (scanned ${files.length} file):`);
  for (const h of newHits.slice(0, 40)) console.error(`  · ${h}`);
  if (newHits.length > 40) console.error(`  … and ${newHits.length - 40} more`);
  console.error(`
${TAG} BD-02/BD-03: a component takes colour from an L3 class (\`.lp-*\` + \`data-palette=…\`),
NEVER from var(--L1) — AND NOT from var(--L2) either; an L2 alias is not a fix.
Drop the \`style={{ …color: 'var(--accent-N)'… }}\` (or similar inline var read)
and let the L3 component class carry the colour semantic. The L2 layer exists
to insulate L3 from L1 rotation — consumers stay on L3.
Non-color L1 axes (--sp-* · --type-* · --radius-* · --motion-* · --z-* · --bp-* ·
--font-* · --lh-* · --ls-* · --ctl-* · --sel-* · --shadow-panel · --weight-*) ARE LEGIT.
`);
  process.exit(1);
}
console.log(`${TAG} PASS · scanned ${files.length} file · 0 new L1-color read · ${baseline.size} baseline`);
process.exit(0);
