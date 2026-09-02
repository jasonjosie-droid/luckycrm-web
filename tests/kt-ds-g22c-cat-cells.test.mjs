#!/usr/bin/env node
// kt-ds-g22c-cat-cells · K-DS-GUARD (NGƯỠNG) · G-22c
//
// SOURCE: §DS-3 BỔ SUNG G-22c · L2-SPEC §2.5 (5 families × 8 slots) landed at
//        DS-2 lô 3 (db35a61) · MASTER phán 03/09 spot-check confirmed all 5×8
//        pairs complete · K-DS_EXECUTOR "Phán ca 9 · LÔ 0-S" guard sequence
//        · #4 of 10 · G-22c unlocked at db35a61.
//
// LUẬT (G-22c): the L2 §2.5 category palette must declare all 8 semantic slots
// per canonical family, everywhere `--cat-*` tokens are defined:
//   families  : cyan · orange · violet · green · rose
//   slots     : solid · contrast · fg · subtle · muted · emphasized · border · focus
//   ⇒ 5 × 8 = 40 declarations expected in globals.css §2.5 block.
// A family missing a slot breaks the "consumer can compose" guarantee: any
// `.lp-*[data-palette=<hue>]` class expects every named slot to exist, so
// removing e.g. `--cat-rose-muted` puts the .th-row background under the rose
// palette in an undefined state.
//
// This guard scans src/**/*.css (per MASTER notice 03/09 · never hard-codes
// globals.css) and, for every canonical hue whose `--cat-<hue>-solid:` is
// declared, verifies the remaining 7 slots are also declared in the same file.
// A missing slot fires a hit at the line of the `-solid:` declaration (as an
// anchor for "add the missing slot in the same block").
//
// The older 3-slot pattern `--cat-<hue>-{stroke, fill, text}` (K-DASH-HEADLINE
// legacy) is a separate family that G-22c does NOT check — it looks only for
// the 8-slot canonical set.
//
// Ⓜ RED→GREEN (fixture-driven via pure fn):
//   RED   · call scanForMissingCells(cssText) with a synthetic block declaring
//           `--cat-rose-solid` but omitting `--cat-rose-muted` → returns
//           {rose: ['muted']}
//   GREEN · add the missing slot → returns {} (all cells present)
//
// Bootstrap baseline at db35a61: 0 entries (spot-check confirms all 40 present).
// Any new missing slot fires immediately.

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g22c-cat-cells.txt');
const TAG = '[kt-ds-g22c-cat-cells · G-22c]';

export const HUES = Object.freeze(['cyan', 'orange', 'violet', 'green', 'rose']);
export const SLOTS = Object.freeze(['solid', 'contrast', 'fg', 'subtle', 'muted', 'emphasized', 'border', 'focus']);

function walkCss(dir, out) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walkCss(p, out);
    else if (extname(name).toLowerCase() === '.css') out.push(p);
  }
}

// Pure fn: scan a CSS text (comment-stripped recommended). Returns
//   Array<{ hue, missing: string[], solidLine: number }>
// — one entry per hue whose `-solid:` is declared but some of the 8 slots are
// missing. Hues without any --cat-<hue>-* declarations are ignored (a family
// not in scope of this file isn't a violation).
export function scanForMissingCells(cssText) {
  const lines = cssText.split('\n');
  const rxDeclGlobal = /(--cat-([a-z]+)-([a-z]+))\s*:/gi;
  // Map<hue, { slots: Set<slot>, solidLine: number|undefined }>
  const perHue = new Map();
  for (let i = 0; i < lines.length; i++) {
    let m;
    rxDeclGlobal.lastIndex = 0;
    while ((m = rxDeclGlobal.exec(lines[i])) !== null) {
      const hue = m[2].toLowerCase();
      const slot = m[3].toLowerCase();
      if (!HUES.includes(hue)) continue;
      if (!SLOTS.includes(slot)) continue; // ignore legacy stroke/fill/text
      if (!perHue.has(hue)) perHue.set(hue, { slots: new Set(), solidLine: undefined });
      const rec = perHue.get(hue);
      rec.slots.add(slot);
      if (slot === 'solid' && rec.solidLine === undefined) rec.solidLine = i + 1;
    }
  }
  const out = [];
  for (const [hue, rec] of perHue.entries()) {
    if (!rec.slots.has('solid')) continue; // no solid → family not established
    const missing = SLOTS.filter((s) => !rec.slots.has(s));
    if (missing.length > 0) out.push({ hue, missing, solidLine: rec.solidLine });
  }
  return out;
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
  walkCss(SRC, files);
  const hits = new Set();
  const missingByFile = new Map();
  for (const f of files) {
    let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
    const scanned = stripComments(raw);
    const missing = scanForMissingCells(scanned);
    if (missing.length === 0) continue;
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    missingByFile.set(rel, missing);
    for (const m of missing) hits.add(`${rel}:${m.solidLine || 1}`);
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-22c · pre-existing --cat-<hue> families with a missing 8-slot cell', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1`);
  }
  if (newHits.length > 0) {
    console.error(`\n${TAG} FAIL · ${newHits.length} --cat-<hue> family(ies) missing 8-slot cell:`);
    for (const h of newHits) {
      const idx = h.lastIndexOf(':');
      const rel = h.slice(0, idx);
      const line = Number(h.slice(idx + 1));
      const mfList = missingByFile.get(rel) || [];
      const mf = mfList.find((x) => (x.solidLine || 1) === line);
      const detail = mf ? ` (${mf.hue} · missing: ${mf.missing.map((s) => `--cat-${mf.hue}-${s}`).join(', ')})` : '';
      console.error(`  · ${h}${detail}`);
    }
    console.error(`
${TAG} L2-SPEC §2.5 · 5 hues × 8 slots = 40 declarations expected per file.
Fix: add the missing slot in the family's declaration block so consumers of
\`.lp-*[data-palette=<hue>]\` can compose the full palette (any missing slot
falls back to undefined, corrupting the tinted surface).
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} .css file · 0 missing cell · ${baseline.size} baseline`);
  process.exit(0);
}
