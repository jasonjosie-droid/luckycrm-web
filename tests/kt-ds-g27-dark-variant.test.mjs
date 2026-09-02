#!/usr/bin/env node
// kt-ds-g27-dark-variant · K-DS-GUARD (KHUNG) · G-27 · BD-13
//
// SOURCE: §DS-3 BỔ SUNG G-27 · BD-13 · DR-09 · DR-42 (Chakra+daisyUI: theme sống BÊN
// TRONG token bằng {_light,_dark}, không phải bằng variant `dark:` ở consumer).
//
// LUẬT (G-27 · BD-13): the `dark:` Tailwind variant attached to a token-bearing
// selector is a violation of the token-first architecture. Dark mode (if declared)
// lives INSIDE the token definition, so consumers stay theme-agnostic. Kỳ này also
// specifies LIGHT-ONLY (D316 · L1-SPEC §1.14 · UI_LAW §1.1 S-14 no dark plan) so any
// `dark:` occurrence is dead code anchoring a future divergence.
//
// Detection: any occurrence of `dark:` prefix on a Tailwind class inside .tsx/.ts.
// Bare `dark` in CSS variable name (--dark-*) is NOT a hit (that's a token name).
//
// Ⓜ RED→GREEN:
//   RED   · `<div className="bg-white dark:bg-black" />`
//   GREEN · remove `dark:` prefix; if dark mode needed, add via token layer

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g27-dark-variant.txt');
const TAG = '[kt-ds-g27-dark-variant · G-27 · BD-13]';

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

// Match `dark:` variant prefix (e.g. dark:bg-black, dark:text-white). Must be inside
// a className string context to avoid matching e.g. `dark:` in a comment or a string.
// A conservative regex: `dark:` followed by a Tailwind-shaped token (letters, digits, /, [, ], -).
const RX_DARK = /\bdark:[a-zA-Z0-9/\[\]_-]+/;

const hits = new Set();
for (const f of files) {
  let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
  const scanned = stripComments(raw);
  const lines = scanned.split('\n');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  for (let i = 0; i < lines.length; i++) {
    if (RX_DARK.test(lines[i])) hits.add(`${rel}:${i + 1}`);
  }
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'G-27 · BD-13 · dark: variant on tokens', { rootDir: ROOT });
  console.log(`${TAG} baseline written · ${n} entries`); process.exit(0);
}
const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
if (fixed.length > 0) console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries`);
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new dark: variant(s):`);
  for (const h of newHits) console.error(`  · ${h}`);
  console.error(`\n${TAG} BD-13: theme lives INSIDE token definition ({_light,_dark}), not at consumer via dark: prefix. Kỳ D316 = LIGHT-ONLY plan.\n`);
  process.exit(1);
}
console.log(`${TAG} PASS · scanned ${files.length} file · 0 new dark: · ${baseline.size} baseline`);
process.exit(0);
