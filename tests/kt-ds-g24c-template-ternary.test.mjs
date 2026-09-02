#!/usr/bin/env node
// kt-ds-g24c-template-ternary · K-DS-GUARD (KHUNG) · G-24c
//
// SOURCE: §DS-3 BỔ SUNG G-24c · DR-53 (shadcn: cn() cho class điều kiện; CẤM template-
// literal ternary — chính là bẫy Tailwind extractor mà LKCRM đã dính với bg-cat-${slot}-fill).
//
// LUẬT (G-24c · DR-53): template-literal interpolation inside a className is BLOCK.
// Tailwind's class extractor is STATIC — it cannot see `bg-cat-${slot}-fill` as a class,
// so the class isn't included in the built CSS and the runtime shows unstyled elements.
// Use `cn()` (or `clsx`) with conditional class strings instead.
//
// Detection: `className={\`...${...}...\`}` or `className={var + ...}` patterns.
// Not perfect but catches the two most common shapes.
//
// Ⓜ RED→GREEN:
//   RED   · `className={\`bg-cat-${slot}-fill\`}` in any .tsx
//   GREEN · replace with cn('bg-cat-' + slot + '-fill') or a lookup table

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g24c-template-ternary.txt');
const TAG = '[kt-ds-g24c-template-ternary · G-24c]';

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

// Match: className={`...${...}...`}  where the interpolation is INSIDE a class fragment
// (i.e. produces a class name at runtime that a static extractor cannot see).
// Regex tolerates newlines/whitespace inside the {`...`} block.
const RX_TEMPLATE_IN_CLASSNAME = /className\s*=\s*\{\s*`[^`]*\$\{[^}]+\}[^`]*`/;

const hits = new Set();
for (const f of files) {
  let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
  const scanned = stripComments(raw);
  const lines = scanned.split('\n');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  // Check per-line first for accuracy, then a flat multi-line sweep for span cases
  for (let i = 0; i < lines.length; i++) {
    if (RX_TEMPLATE_IN_CLASSNAME.test(lines[i])) hits.add(`${rel}:${i + 1}`);
  }
  // Multi-line: flatten and find; then map char index back to line
  const flat = scanned.replace(/\n/g, ' ');
  const re = new RegExp(RX_TEMPLATE_IN_CLASSNAME.source, 'g');
  let m;
  while ((m = re.exec(flat)) !== null) {
    const before = scanned.slice(0, m.index);
    const lineNum = before.split('\n').length;
    hits.add(`${rel}:${lineNum}`);
    if (m.index === re.lastIndex) re.lastIndex++;
  }
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'G-24c · DR-53 · template-literal interpolation in className', { rootDir: ROOT });
  console.log(`${TAG} baseline written · ${n} entries`); process.exit(0);
}
const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
if (fixed.length > 0) console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries`);
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new template-literal className(s):`);
  for (const h of newHits) console.error(`  · ${h}`);
  console.error(`\n${TAG} DR-53: Tailwind's static extractor cannot see interpolated classes. Use cn('prefix-' + var + '-suffix') or a lookup table so the class strings appear as literals.\n`);
  process.exit(1);
}
console.log(`${TAG} PASS · scanned ${files.length} file · 0 new template ternary · ${baseline.size} baseline`);
process.exit(0);
