#!/usr/bin/env node
// kt-ds-g30b-data-aria · K-DS-GUARD (KHUNG) · G-30b
//
// SOURCE: §DS-3 BỔ SUNG G-30b · DR-55 (shadcn: trạng thái bằng data-attribute
// data-invalid/data-disabled/data-icon + aria tương ứng).
//
// LUẬT (G-30b · DR-55): State is expressed via BOTH data-* (machine-addressable for
// CSS selectors) AND aria-* (accessibility). Using aria-invalid without data-invalid
// (or vice versa) breaks the CSS selectors that target data-* to style states.
//
// Detection: JSX line contains `aria-invalid=`, `aria-disabled=`, `aria-selected=`,
// `aria-expanded=`, `aria-checked=` but NOT the paired data-<same-suffix>=.
//
// Ⓜ RED→GREEN:
//   RED   · `<input aria-invalid={true} />` without `data-invalid={true}`
//   GREEN · add matching `data-invalid={hasError}` alongside

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g30b-data-aria.txt');
const TAG = '[kt-ds-g30b-data-aria · G-30b]';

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

// State-carrying aria attributes that should have a paired data-*
// (aria-hidden / aria-label / aria-labelledby are informational, not paired state.)
const PAIRED = ['invalid', 'disabled', 'selected', 'expanded', 'checked'];
const RX_ARIA = new RegExp(`\\baria-(${PAIRED.join('|')})=`);

const hits = new Set();
for (const f of files) {
  let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
  const scanned = stripComments(raw);
  const lines = scanned.split('\n');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(RX_ARIA);
    if (!m) continue;
    const suffix = m[1];
    // Look for paired `data-<suffix>=` within ±3 lines (JSX element may span lines)
    let paired = false;
    for (let d = -3; d <= 3; d++) {
      const ln = lines[i + d];
      if (!ln) continue;
      if (new RegExp(`\\bdata-${suffix}=`).test(ln)) { paired = true; break; }
    }
    if (!paired) hits.add(`${rel}:${i + 1}`);
  }
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'G-30b · DR-55 · aria-* without paired data-*', { rootDir: ROOT });
  console.log(`${TAG} baseline written · ${n} entries`); process.exit(0);
}
const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
if (fixed.length > 0) console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries`);
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new aria-* without paired data-*:`);
  for (const h of newHits) console.error(`  · ${h}`);
  console.error(`\n${TAG} DR-55: state must carry BOTH data-* (CSS target) and aria-* (a11y). Add data-<same-suffix>=... alongside the aria-* attribute.\n`);
  process.exit(1);
}
console.log(`${TAG} PASS · scanned ${files.length} file · 0 new · ${baseline.size} baseline`);
process.exit(0);
