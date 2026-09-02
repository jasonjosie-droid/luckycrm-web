#!/usr/bin/env node
// kt-ds-g19b-zindex-manual · K-DS-GUARD (KHUNG) · G-19b
//
// SOURCE: §DS-3 BỔ SUNG G-19b · UI_LAW §1.3 S-10 z-index scale · DR-07 · DR-56 · MUI z-index rationale
// ("z-index acts as a browser-wide GLOBAL VALUE, must be centralised").
//
// LUẬT (G-19b): raw z-index numbers are forbidden across .tsx/.ts AND .css — z-index values
// MUST come from the --z-* token scale (--z-base|sticky|rail|appbar|drawer|dropdown|modal|
// toast|tooltip). 24 raw occurrences currently exist (22 in `.tsx/.ts` per cat 1l-zindex + 2
// in `.css` per cat 1l-zindex-css) — baseline ratchet allows them until DS-4 lands the token
// scale, forbids NEW additions.
//
// NGƯỠNG LÔ 0 vòng 2 · 0.b widen (MASTER phán ca 9 · 03/09):
// The KHUNG-landed regex caught only `z-[N]` arbitrary Tailwind + `zIndex:` inline; it missed
// (a) the bare Tailwind form `z-N` / `-z-N` (Tailwind's fixed scale z-0..z-50 · z-auto) and
// (b) CSS `z-index:` in raw `.css` files. Widen to all three shapes; extend EXTS to include
// `.css`. Hand-verified 12 M3 vòng 1 extras against source at 9c1c5ab: 7 THẬT rows are on
// lines a source-line scanner CAN see (5 Tailwind bare + 2 CSS), 5 SAI rows are pass-B/pass-A
// scanner artifacts on JSX-open lines where no z-* utility physically appears (they collapse
// with their pass-A THẬT sibling once kt-ds-m3-reconcile keys by `${cat}::${file}::${value}`
// per phán Q5-B). Regen baseline with KT_DS_BASELINE_ALLOW_NEW=1 · every added entry pairs
// 1:1 with a hand-verified survey row (see SHIP report).
//
// Ⓜ RED→GREEN:
//   RED   · add `<div className="z-10">` or `<div style={{ zIndex: 9999 }} />` or
//           `.foo { z-index: 42; }` in a .css file
//   GREEN · remove the raw value and use `--z-*` token via CSS class

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g19b-zindex-manual.txt');
const TAG = '[kt-ds-g19b-zindex-manual · G-19b]';

const EXTS = new Set(['.tsx', '.ts', '.css']);
const ROOTS = [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components')];
const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (EXTS.has(extname(name))) files.push(p);
  }
}
for (const r of ROOTS) if (readdirSync.length && dirExists(r)) walk(r);
function dirExists(p) { try { return statSync(p).isDirectory(); } catch { return false; } }

// Match: z-[N] arbitrary Tailwind · z-N bare Tailwind (z-0/10/20/30/40/50/auto plus negatives)
// · zIndex: N inline React style · z-index: N in CSS (files + JSX style attr)
// Bare-form uses `(?:^|[^\w-])` prefix + `(?![\w-])` suffix to avoid matching mid-identifier
// or Tailwind opacity suffix chains like `z-30-foo` (rare / non-standard).
const RX_TAILWIND_Z_ARBITRARY = /(?:^|[^\w-])-?z-\[\d+(?:\.\d+)?(?:px)?\]/;
const RX_TAILWIND_Z_BARE = /(?:^|[^\w-])-?z-(?:auto|\d+)(?![\w-])/;
const RX_INLINE_Z = /\bzIndex\s*:\s*(?:\d+|['"`]?\d+px['"`]?)/;
const RX_CSS_ZINDEX = /\bz-index\s*:\s*(?:auto|\d+)/i;

function lineHit(line, ext) {
  if (ext === '.css') return RX_CSS_ZINDEX.test(line);
  // .tsx/.ts — any of the four (JSX style attr with `z-index:` is also caught by RX_CSS_ZINDEX)
  return RX_TAILWIND_Z_ARBITRARY.test(line)
      || RX_TAILWIND_Z_BARE.test(line)
      || RX_INLINE_Z.test(line)
      || RX_CSS_ZINDEX.test(line);
}

const hits = new Set();
for (const f of files) {
  let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
  const ext = extname(f);
  // stripComments handles JS/TS/CSS-style comments uniformly; safe for both file kinds.
  const scanned = stripComments(raw);
  const lines = scanned.split('\n');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  for (let i = 0; i < lines.length; i++) {
    if (lineHit(lines[i], ext)) hits.add(`${rel}:${i + 1}`);
  }
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'G-19b · pre-existing raw z-index in .tsx/.ts/.css; ratchet only', { rootDir: ROOT });
  console.log(`${TAG} baseline written · ${n} entries`); process.exit(0);
}
const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
if (fixed.length > 0) console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries`);
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new raw z-index outside baseline:`);
  for (const h of newHits) console.error(`  · ${h}`);
  console.error(`\n${TAG} Use --z-* token via CSS class instead. Nine tokens: base·sticky·rail·appbar·drawer·dropdown·modal·toast·tooltip (100-step interval so new layers can be inserted).\n`);
  process.exit(1);
}
console.log(`${TAG} PASS · scanned ${files.length} file · 0 new raw z-index · ${baseline.size} baseline`);
process.exit(0);
