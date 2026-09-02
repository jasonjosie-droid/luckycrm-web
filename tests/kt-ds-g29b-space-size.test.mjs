#!/usr/bin/env node
// kt-ds-g29b-space-size · K-DS-GUARD (KHUNG) · G-29b
//
// SOURCE: §DS-3 BỔ SUNG G-29b · DR-50 (shadcn: CẤM space-x-*/space-y-*; dùng flex+gap) ·
// DR-51 (shadcn: dùng size-* khi rộng == cao).
//
// LUẬT (G-29b · DR-50 + DR-51):
//   (i) space-x-* and space-y-* Tailwind utilities are BLOCK — use flex/grid + gap-*.
//       (space-x/y sibling-selector approach breaks when children are conditionally
//       rendered or when flex-wrap kicks in.)
//   (ii) When width == height, use `size-N` instead of `w-N h-N` (redundant class pair).
//
// Ⓜ RED→GREEN:
//   RED   · add `<div className="space-x-2">...</div>` OR `<div className="w-8 h-8">`
//   GREEN · switch to `<div className="flex gap-2">` OR `<div className="size-8">`

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g29b-space-size.txt');
const TAG = '[kt-ds-g29b-space-size · G-29b]';

const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (['.tsx', '.ts'].includes(extname(name))) files.push(p);
  }
}
for (const r of [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components')]) {
  try { if (statSync(r).isDirectory()) walk(r); } catch {}
}

// (i) space-x-N / space-y-N inside className attribute
const RX_SPACE = /\bspace-[xy]-\d+/;
// (ii) w-N h-M where N == M inside className. Look at each className string on line.
const RX_CLASSNAME = /className\s*=\s*["'`{]([^"'`}]*)["'`}]/g;
const RX_WH_PAIR = /\bw-(\d+)\b[^"']*\bh-(\d+)\b/;
const RX_HW_PAIR = /\bh-(\d+)\b[^"']*\bw-(\d+)\b/;

const hits = new Set();
for (const f of files) {
  let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
  const scanned = stripComments(raw);
  const lines = scanned.split('\n');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (RX_SPACE.test(ln)) { hits.add(`${rel}:${i + 1}`); continue; }
    // Extract className values on this line and check w-N h-N pair
    const rx = new RegExp(RX_CLASSNAME.source, 'g');
    let m;
    while ((m = rx.exec(ln)) !== null) {
      const classes = m[1] || '';
      const p1 = classes.match(RX_WH_PAIR);
      const p2 = classes.match(RX_HW_PAIR);
      if (p1 && p1[1] === p1[2]) { hits.add(`${rel}:${i + 1}`); break; }
      if (p2 && p2[1] === p2[2]) { hits.add(`${rel}:${i + 1}`); break; }
    }
  }
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'G-29b · DR-50 + DR-51 · space-x/y and w-N h-N same-value', { rootDir: ROOT });
  console.log(`${TAG} baseline written · ${n} entries`); process.exit(0);
}
const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
if (fixed.length > 0) console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries`);
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new violation(s):`);
  for (const h of newHits) console.error(`  · ${h}`);
  console.error(`\n${TAG} DR-50: use flex/grid + gap-* instead of space-x/y. DR-51: use size-N when width == height.\n`);
  process.exit(1);
}
console.log(`${TAG} PASS · scanned ${files.length} file · 0 new · ${baseline.size} baseline`);
process.exit(0);
