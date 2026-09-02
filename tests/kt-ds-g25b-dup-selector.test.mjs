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
import { stripComments } from './_lib/strip-comments.mjs';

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

// Parse selectors with brace-depth-tracked scope. A scope = the ancestor at-rule
// (or 'top' at depth 0). Two selectors clash only when they share BOTH file and scope.
//
// 0.b brace-loop fix (MASTER B+ addendum · G-25b false-positive):
//   Original code pushed a frame ONLY when the selector started with `@`, but popped on
//   EVERY `}`. Inside `@media { .a{} .b{} }`, the closing `}` of `.a` popped the @media
//   scope and every subsequent selector in the block was attributed to `top`.
//   Fix: push a frame for EVERY `{` (marked at-rule or plain); pop every `}`; the
//   scope of a selector is the nearest AT-RULE ancestor in the stack (or 'top').
const hits = new Set();
for (const f of files) {
  let raw;
  try { raw = readFileSync(f, 'utf8'); } catch { continue; }
  const scanned = stripComments(raw);
  const lines = scanned.split('\n');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  // Frame stack: each entry is { kind: 'at'|'plain', label }. 'top' is implicit floor.
  const frames = [];
  const nearestAtScope = () => {
    for (let k = frames.length - 1; k >= 0; k--) if (frames[k].kind === 'at') return frames[k].label;
    return 'top';
  };
  const selectorsBySame = new Map(); // key = `${scope}::${selector}` → array of line nums
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let j = 0;
    while (j < line.length) {
      const openIdx = line.indexOf('{', j);
      const closeIdx = line.indexOf('}', j);
      let next = -1; let ch;
      if (openIdx >= 0 && (closeIdx < 0 || openIdx < closeIdx)) { next = openIdx; ch = '{'; }
      else if (closeIdx >= 0) { next = closeIdx; ch = '}'; }
      else break;
      if (ch === '{') {
        const selRaw = line.slice(j, next).trim().replace(/\s+/g, ' ');
        const selector = selRaw;
        if (selector.startsWith('@')) {
          // At-rule opens a new scope AND pushes an at-frame.
          frames.push({ kind: 'at', label: selector });
        } else {
          // Plain selector: still push a frame so the matching `}` pops something,
          // but DO NOT change the ancestor at-rule scope.
          frames.push({ kind: 'plain', label: selector });
          if (selector.length > 0) {
            const scope = nearestAtScope();
            const key = `${scope}::${selector}`;
            if (!selectorsBySame.has(key)) selectorsBySame.set(key, []);
            selectorsBySame.get(key).push(i + 1);
          }
        }
      } else {
        // Pop one frame per `}` (never dip below the implicit 'top').
        if (frames.length > 0) frames.pop();
      }
      j = next + 1;
    }
  }
  for (const [key, lineNums] of selectorsBySame.entries()) {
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
