#!/usr/bin/env node
// kt-ds-g22-pair-bg-ink · K-DS-GUARD (NGƯỠNG) · G-22
//
// SOURCE: §DS-3 BỔ SUNG G-22 · BD-09 (D316 cơ chế ①: cặp `--c-<vai>` / `--c-<vai>-on`
//        — khai nền mà thiếu chữ ⇒ FIX) · L1-SPEC §1.2 "CẶP NỀN-MỰC · mọi nền ĐẶC
//        phải có mực đi kèm" · L2-SPEC §2.5 5-family × 8-cell palette (solid + contrast).
//        K-DS_EXECUTOR "Phán ca 9 · LÔ 0-S" (guard sequence · #2 of 10).
//
// LUẬT (G-22): every solid-background TOKEN declared in globals.css MUST have a
// paired ink token declared in the same file:
//   L1 §1.2 · `--c-<role>:` (no suffix, solid BG)   MUST pair with `--c-<role>-on:`
//   L2 §2.5 · `--cat-<hue>-solid:`                   MUST pair with `--cat-<hue>-contrast:`
// The pair is what makes background swaps SAFE: any consumer that paints a solid
// surface with `--c-action` (or `--cat-orange-solid`) can pin its readable text
// to `--c-action-on` (or `--cat-orange-contrast`) knowing the contrast is
// authored, not guessed. Break the pair (delete a companion) and the guard
// fires so the missing ink can be restored before a component ships.
//
// Ⓜ RED→GREEN (fixture-driven · no src/ mutation · L-02 preserves globals.css
// as the single canonical L1/L2 declaration surface):
//   RED   · call scanForPairViolations() with a synthetic CSS string that
//           declares `--c-foo:` (solid) without `--c-foo-on:` → returns 1 hit
//   GREEN · add the missing `--c-foo-on:` line → returns 0 hits
// The runner scans REAL globals.css only; the Ⓜ uses the exported pure fn.
//
// Bootstrap baseline: any current unpaired declaration is captured as a
// pre-existing DS-4 red-map entry (per phán "bootstrap = DS-4 red map").
// Expected at db35a61: 0 unpaired (all 3 L1 §1.2 pairs + all 5 L2 §2.5
// solid+contrast pairs are complete per MASTER spot-check).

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
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g22-pair-bg-ink.txt');
const TAG = '[kt-ds-g22-pair-bg-ink · G-22]';

// Walk src/**/*.css per MASTER notice 03/09 (DS-2 lô 4 will introduce
// ds-layers.css · guards must not hard-code globals.css). L1/L2 tokens SHOULD
// live only in globals.css by §5 nhà chung, but if any other .css file
// declares an L1 `--c-<role>:` or L2 `--cat-<hue>-solid:` without its ink
// companion, G-22 catches it wherever it lands.
function walkCss(dir, out) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walkCss(p, out);
    else if (extname(name).toLowerCase() === '.css') out.push(p);
  }
}

// Pure fn: scan a CSS text (already-stripped of comments recommended). Returns
// Array<{ line, name, expected }> — one entry per solid-BG declaration whose
// paired ink companion is not declared elsewhere in the same text.
// Rules encoded:
//   `--c-<role>:` (no suffix ending in `-on`)     → expect `--c-<role>-on:`
//   `--cat-<hue>-solid:`                           → expect `--cat-<hue>-contrast:`
// Also carries the FILENAME-agnostic mode: the check runs entirely against the
// declaration set in the passed text; other files' declarations are ignored.
// That matches the L2 CONTRACT "L1/L2 declared in globals.css only" (any other
// file declaring an L1 token is a separate bug outside G-22's scope).
export function scanForPairViolations(cssText) {
  const lines = cssText.split('\n');
  const declByName = new Map(); // name → line number of first declaration
  const rxDecl = /^\s*(--[a-z][a-z0-9-]*)\s*:/i;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(rxDecl);
    if (m && !declByName.has(m[1])) declByName.set(m[1], i + 1);
  }
  const hits = [];
  for (const [name, line] of declByName.entries()) {
    // L1 §1.2 solid-BG pair
    const mCsolid = name.match(/^--c-([a-z][a-z0-9-]*)$/);
    if (mCsolid && !name.endsWith('-on')) {
      const expected = `${name}-on`;
      if (!declByName.has(expected)) hits.push({ line, name, expected });
      continue;
    }
    // L2 §2.5 solid + contrast pair
    const mCatSolid = name.match(/^--cat-([a-z]+)-solid$/);
    if (mCatSolid) {
      const expected = `--cat-${mCatSolid[1]}-contrast`;
      if (!declByName.has(expected)) hits.push({ line, name, expected });
    }
  }
  return hits;
}

// Top-level EXEMPTIONS + runner call (R8/D329 pairing rule: exports EXEMPTIONS ⇔
// calls assertExemptions). Empty array today — no exemption is pre-approved for
// this guard; every unpaired declaration is a real defect until fixed.
export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`);
  process.exit(1);
}

// Only run the file-based scanner when invoked directly. Importing this module
// (e.g. from a Ⓜ verifier or future L-02 consumer) does NOT run the scanner.
import { pathToFileURL } from 'node:url';
const invokedAsMain = typeof process.argv[1] === 'string'
  && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedAsMain) {
  const files = [];
  walkCss(SRC, files);
  const hits = new Set();
  const violationsByFile = new Map();
  for (const f of files) {
    let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
    const scanned = stripComments(raw);
    const violations = scanForPairViolations(scanned);
    if (violations.length === 0) continue;
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    violationsByFile.set(rel, violations);
    for (const v of violations) hits.add(`${rel}:${v.line}`);
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-22 · pre-existing solid-BG tokens without paired -on/-contrast (bootstrap = DS-4 red map)', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1`);
  }
  if (newHits.length > 0) {
    console.error(`\n${TAG} FAIL · ${newHits.length} new solid-BG token without paired ink:`);
    for (const h of newHits) {
      const idx = h.lastIndexOf(':');
      const rel = h.slice(0, idx);
      const line = Number(h.slice(idx + 1));
      const vs = violationsByFile.get(rel) || [];
      const v = vs.find((x) => x.line === line);
      const detail = v ? ` (${v.name} expects ${v.expected})` : '';
      console.error(`  · ${h}${detail}`);
    }
    console.error(`
${TAG} BD-09 (D316 cơ chế ①): mọi nền ĐẶC phải có mực đi kèm.
Fix: add the missing '-on' / '-contrast' companion in the SAME .css file at the
same declaration section, so consumers painting a solid surface with this token
can pin readable text without guessing contrast.
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} .css file · 0 unpaired solid-BG · ${baseline.size} baseline`);
  process.exit(0);
}
