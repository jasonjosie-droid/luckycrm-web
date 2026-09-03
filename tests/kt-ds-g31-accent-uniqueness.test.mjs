#!/usr/bin/env node
// kt-ds-g31-accent-uniqueness · K-DS-GUARD (NGƯỠNG) · G-31 · DR-20
//
// SOURCE: §DS-3 BỔ SUNG G-31 · DR-20 (accent uniqueness · mỗi route đếm --p-solid
//        mức nhấn cao nhất >1 lần) · K-DS_EXECUTOR "Phán ca 10 · L3 group new-guard
//        sequence" · new-guard #4 of 4 · last new guard before G-23b + G-19c close.
//
// LUẬT (G-31 · DR-20): the highest-emphasis palette variant `lp-btn--solid` (or
// equivalent solid class) is the accent — the ONE most-emphasized visual signal
// that pulls the user's eye to the primary action. When two or more solid
// buttons compete in the same route/file, the accent dilutes and the user
// loses the "what's the primary action here" signal.
//
// Detection (STARTER shape · per-file count, MASTER may widen to per-route
// grouping if evidence warrants):
//   RED clause (accent-competition) · a .tsx/.ts file declaring 2+ JSX
//     lowercase-tag elements whose className token set contains `lp-btn--solid`.
//     Per-file count is a tractable approximation of per-route uniqueness: a
//     file rendering 2+ solid buttons dilutes accent regardless of routing;
//     a file with 1 solid rendered on many routes is still 1 accent per render
//     context. Per-route grouping (walking page.tsx + component graph) is a
//     future widen candidate if per-file misses too many real violations.
//
// Ⓜ RED→GREEN (pure fn · fixture-driven · no src/ mutation):
//   RED  (two solid)      · file with `<button className="lp-btn lp-btn--solid">Save</button>` +
//                          `<button className="lp-btn lp-btn--solid">Save copy</button>`  → 1 hit (count=2)
//   GREEN (one solid)     · file with 1 `lp-btn--solid` and any number of non-solid variants  → 0 hits
//   GREEN (no solid)      · file with 0 `lp-btn--solid`                                       → 0 hits
//   GREEN (uppercase Tag) · file with `<Button variant="solid">` × 2                          → 0 hits (component's internal impl is enforcement point)
//   GREEN (variant token in non-JSX context) · `const s = 'lp-btn--solid';`                  → 0 hits (starter matches only inside JSX className attributes)
//
// Bootstrap baseline: whatever files declare 2+ `lp-btn--solid` today. That set
// IS the DR-20 red map for DS-4 accent-uniqueness sweep; per-site fix demotes
// the secondary buttons to `lp-btn--subtle`/`lp-btn--outline`/`lp-btn--ghost`.

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g31-accent-uniqueness.txt');
const TAG = '[kt-ds-g31-accent-uniqueness · G-31 · DR-20]';

// JSX lowercase-tag with className containing an `lp-btn--solid` token.
// Supports single/double/template-literal className values. Case-sensitive tag
// name enforces lowercase-only match (skips <Button variant="solid"/> · a JSX
// component reference whose accent enforcement belongs to the component impl).
const RX_JSX_TAG_WITH_CLASSNAME = /<([a-z][a-z0-9]*)\b[^>]*className\s*=\s*(?:{`([^`]*)`}|['"]([^'"]*)['"])/g;

function walkTsx(dir, out) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walkTsx(p, out);
    else if (['.tsx', '.ts'].includes(extname(name).toLowerCase())) out.push(p);
  }
}

// Pure fn: given a .tsx text (comment-stripped by caller for real files),
// return the count of JSX lowercase-tag elements whose className contains
// the `lp-btn--solid` token. Callers decide the threshold (>1 = RED per file).
export function countSolidAccents(text) {
  let count = 0;
  RX_JSX_TAG_WITH_CLASSNAME.lastIndex = 0;
  let m;
  while ((m = RX_JSX_TAG_WITH_CLASSNAME.exec(text)) !== null) {
    const cls = (m[2] ?? m[3] ?? '').trim();
    if (!cls) continue;
    // Split into tokens after stripping template interpolation slots (${...})
    // so a template like `lp-btn ${solid ? 'lp-btn--solid' : 'lp-btn--ghost'}`
    // contributes the literal fragments only. This is a starter simplification
    // (misses conditional variants); MASTER may widen if evidence warrants.
    const clsPlain = cls.replace(/\$\{[^}]*\}/g, ' ');
    const tokens = clsPlain.split(/\s+/).filter(Boolean);
    if (tokens.includes('lp-btn--solid')) count++;
  }
  return count;
}

// Pure fn: given a .tsx text, return line numbers of the JSX tags carrying
// `lp-btn--solid` when count > 1 (all occurrences, so DS-4 sees every site).
export function locateSolidAccents(text) {
  const locations = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    RX_JSX_TAG_WITH_CLASSNAME.lastIndex = 0;
    let m;
    while ((m = RX_JSX_TAG_WITH_CLASSNAME.exec(ln)) !== null) {
      const cls = (m[2] ?? m[3] ?? '').trim();
      if (!cls) continue;
      const clsPlain = cls.replace(/\$\{[^}]*\}/g, ' ');
      const tokens = clsPlain.split(/\s+/).filter(Boolean);
      if (tokens.includes('lp-btn--solid')) locations.push({ line: i + 1, tag: m[1] });
    }
  }
  return locations;
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`);
  process.exit(1);
}

const invokedAsMain = typeof process.argv[1] === 'string'
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedAsMain) {
  const files = [];
  for (const r of [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components')]) {
    try { if (statSync(r).isDirectory()) walkTsx(r, files); } catch {}
  }
  const hits = new Set();
  const detailsByFile = new Map();
  for (const f of files) {
    let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
    const scanned = stripComments(raw);
    const count = countSolidAccents(scanned);
    if (count <= 1) continue;
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    const locations = locateSolidAccents(scanned);
    detailsByFile.set(rel, { count, locations });
    // Emit ONE hit per file, anchored at the FIRST solid-accent line so ratchet
    // content-pairing works cleanly across line-shifts.
    const firstLine = locations[0]?.line ?? 1;
    hits.add(`${rel}:${firstLine}`);
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-31 · pre-existing files with 2+ lp-btn--solid accents (bootstrap = DR-20 red map · DS-4 accent-uniqueness sweep target)', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 fixes`);
  }
  if (newHits.length > 0) {
    console.error(`\n${TAG} FAIL · ${newHits.length} new accent-uniqueness violation(s):`);
    for (const h of newHits) {
      const idx = h.lastIndexOf(':');
      const rel = h.slice(0, idx);
      const d = detailsByFile.get(rel);
      if (d) {
        const locSummary = d.locations.map((l) => `${l.tag}@:${l.line}`).join(', ');
        console.error(`  · ${h}  [count=${d.count} · ${locSummary}]`);
      } else {
        console.error(`  · ${h}`);
      }
    }
    console.error(`
${TAG} DR-20: the highest-emphasis palette variant (lp-btn--solid) is THE accent —
one per route/file. Multiple solid buttons in one file dilute the accent and
break the primary-action signal.

Fix pattern:
  Demote secondary solid buttons to lp-btn--subtle / lp-btn--outline / lp-btn--ghost.
  Keep exactly ONE lp-btn--solid per file (the primary action).
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} file · 0 new · ${baseline.size} baseline`);
  process.exit(0);
}
