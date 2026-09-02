#!/usr/bin/env node
// kt-ds-g25b-dup-selector · K-DS-GUARD (KHUNG) · G-25b
//
// SOURCE: §DS-3 BỔ SUNG · Ⓜ-D2 pinned = A SEMANTIC (8 samples) · MASTER_ADJUDICATIONS §Ⓜ-D2
// (regex intra-file same-scope dup; postcss B over-counts breakpoint-multi and is REJECTED).
//
// LUẬT (G-25b · Ⓜ-D2 A semantic): The same selector repeated inside ONE scope of ONE
// .css file is a bug (unintentional override). Selectors repeated across DIFFERENT
// @media blocks (e.g. `.gag-shell` at min-width 768 + at max-width 900) is legitimate
// responsive design — NOT a hit.
//
// Approach: scan CSS files with brace-depth tracking. Report selectors that repeat
// at the SAME scope (same depth-0 file · same @media block). @media at breakpoints
// is a separate scope from top-level and from each other, per A semantic.
//
// Ⓜ RED→GREEN:
//   RED   · add `.dup-selector-red-test { color: red; }` twice at top level of any .css
//         · run test → EXIT 1 with the second occurrence line
//   GREEN · remove duplicates → EXIT 0
//
// Baseline: pre-existing 8-ish A-semantic dups ratchet to shrink-only.

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { scanCssSelectorScopes, groupDupSelectors } from './_lib/css-scope.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g25b-dup-selector.txt');
const TAG = '[kt-ds-g25b-dup-selector · G-25b · Ⓜ-D2 A]';

const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (extname(name).toLowerCase() === '.css') files.push(p);
  }
}
walk(SRC);

// Brace-depth scope parser lives in tests/_lib/css-scope.mjs · L-02 (shared with
// kt-ds-m3-reconcile for the vòng 3 verified exemption of 2e-dup-selector).
// The 0.b brace-loop fix (MASTER B+ addendum · G-25b false-positive · push a
// frame for EVERY `{`, mark at/plain, pop every `}`, scope = nearest at-rule
// ancestor) is the canonical implementation there.
const hits = new Set();
for (const f of files) {
  let raw;
  try { raw = readFileSync(f, 'utf8'); } catch { continue; }
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  const records = scanCssSelectorScopes(raw);
  const grouped = groupDupSelectors(records);
  for (const [, lineNums] of grouped.entries()) {
    if (lineNums.length <= 1) continue;
    // A-semantic hit: every duplicate occurrence past the first is reported.
    for (let k = 1; k < lineNums.length; k++) {
      hits.add(`${rel}:${lineNums[k]}`);
    }
  }
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS self-check: ${err.message}`);
  process.exit(1);
}

if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'G-25b · Ⓜ-D2 A semantic · pre-existing intra-scope duplicate selectors in .css', { rootDir: ROOT });
  console.log(`${TAG} baseline written · ${n} entries`);
  process.exit(0);
}
const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
if (fixed.length > 0) {
  console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1`);
}
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new duplicate selector(s) outside baseline (scanned ${files.length} .css):`);
  for (const h of newHits) console.error(`  · ${h}`);
  console.error(`
${TAG} Ⓜ-D2 A semantic: SAME selector repeated inside ONE scope = bug (unintentional override).
Legitimate responsive: same selector across DIFFERENT @media blocks — allowed, not a hit.
Cách sửa: gộp hai rule cùng selector cùng scope thành một; nếu bạn cần override có chủ đích,
tách thành SELECTOR KHÁC (thêm class ngữ nghĩa) hoặc dời vào @media riêng.
`);
  process.exit(1);
}
console.log(`${TAG} PASS · scanned ${files.length} .css file · 0 new dup · ${baseline.size} baseline entries`);
process.exit(0);
