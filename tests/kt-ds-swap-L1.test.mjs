#!/usr/bin/env node
// kt-ds-swap-L1 · K-DS-ARCH M1 · G1 · SOURCE: §DS-R R1 · §DS-2 lô 6 · Phán ca 10
//
// INVARIANT (G1): "đổi THEME → sửa L1 → 0 file component"
//   The L1 block in globals.css between `K-DS L1 · begin/end` markers is the SOLE
//   home of every primitive token it declares. Swapping the entire block for a
//   different theme (same names, different values) requires 0 changes anywhere
//   under src/app · src/components · src/styles because every consumer references
//   these tokens via var(--<name>).
//
// MECHANISM: parse the L1 block, extract the set of `--<name>:` declarations.
// Then scan every .css file under src/ for the SAME `--<name>:` declarations
// OUTSIDE the L1 block. Any duplicate is a second home — G1 broken.
//
// Ⓜ RED→GREEN: add `--ink-1: #000;` anywhere outside the L1 markers ⇒ RED
//              remove it ⇒ GREEN.

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);
const ROOT       = join(__dirname, '..');
const GLOBALS    = join(ROOT, 'src', 'app', 'globals.css');
const TAG        = '[kt-ds-swap-L1 · M1 · G1]';

const L1_BEGIN = '/* ═══ K-DS L1 · PRIMITIVE · BẢN KHẮC · begin ═══ */';
const L1_END   = '/* ═══ K-DS L1 · PRIMITIVE · BẢN KHẮC · end ═══ */';

function readL1Body(src) {
  const iBegin = src.indexOf(L1_BEGIN);
  const iEnd   = src.indexOf(L1_END);
  if (iBegin < 0 || iEnd < 0 || iEnd < iBegin) return null;
  return src.slice(iBegin + L1_BEGIN.length, iEnd);
}

function tokenNames(body) {
  const set = new Set();
  const re = /(--[a-z0-9-]+)\s*:/gi;
  let m;
  while ((m = re.exec(body)) !== null) set.add(m[1]);
  return set;
}

// --- Extract L1 token set from globals.css --------------------------------
const globalsSrc = readFileSync(GLOBALS, 'utf8');
const l1Body = readL1Body(globalsSrc);
if (l1Body == null) {
  console.error(`${TAG} FAIL · L1 markers missing in globals.css`);
  process.exit(1);
}
const L1_TOKENS = tokenNames(l1Body);

// --- Scan all CSS files under src/ (excluding L1 block region) -----------
const CSS_ROOTS = [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components'), join(ROOT, 'src', 'styles')];
const cssFiles = [];
function walk(dir) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (extname(name) === '.css') cssFiles.push(p);
  }
}
for (const r of CSS_ROOTS) walk(r);

// Strip all `@media (...) { ... }` blocks from a scan region — @media declarations
// are conditional overrides (e.g. reduced-motion sets --motion-* to 0.01ms; L4
// mobile @media sets --size-unit: var(--density-unit-touch)) NOT duplicate primary
// homes. G1's "one home" invariant is about the top-level :root declaration.
function stripMediaBlocks(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const atMedia = src.indexOf('@media', i);
    if (atMedia < 0) { out.push(src.slice(i)); break; }
    out.push(src.slice(i, atMedia));
    // Find the matching brace for this @media block
    const openBrace = src.indexOf('{', atMedia);
    if (openBrace < 0) { out.push(src.slice(atMedia)); break; }
    let depth = 1, k = openBrace + 1;
    while (k < src.length && depth > 0) {
      if (src[k] === '{') depth++;
      else if (src[k] === '}') depth--;
      k++;
    }
    // Preserve newline count so line numbers remain accurate for other checks
    const blockLen = k - atMedia;
    const nl = src.slice(atMedia, k).split('\n').length - 1;
    out.push('\n'.repeat(nl));
    i = k;
  }
  return out.join('');
}

// For globals.css, strip the L1 block region before scanning; for others, scan whole.
// Then strip @media blocks (conditional overrides are not duplicates).
const duplicates = [];
for (const f of cssFiles) {
  const raw = readFileSync(f, 'utf8');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  let scanArea = raw;
  if (f === GLOBALS) {
    const iBegin = raw.indexOf(L1_BEGIN);
    const iEnd   = raw.indexOf(L1_END) + L1_END.length;
    scanArea = raw.slice(0, iBegin) + '\n'.repeat(l1Body.split('\n').length) + raw.slice(iEnd);
  }
  scanArea = stripMediaBlocks(scanArea);
  const lines = scanArea.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const re = /(--[a-z0-9-]+)\s*:/gi;
    let m;
    while ((m = re.exec(lines[i])) !== null) {
      if (L1_TOKENS.has(m[1])) duplicates.push(`${rel}:${i + 1} · ${m[1]}`);
    }
  }
}

// --- EXEMPTIONS · D329 · every entry carries runnable verify() -----------
export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

if (duplicates.length > 0) {
  console.error(`\n${TAG} FAIL · ${duplicates.length} L1 token(s) redeclared outside the L1 block (G1 broken):`);
  for (const d of duplicates.slice(0, 20)) console.error(`  · ${d}`);
  console.error(`\n${TAG} L1 is the SOLE home of these tokens (R18 · Phán ca 10). Move the duplicate declaration into the L1 block between the markers, then consumers pick it up via var().`);
  process.exit(1);
}

console.log(`${TAG} PASS · L1 declares ${L1_TOKENS.size} tokens · 0 duplicate declaration anywhere under src/ (G1 · theme swap = single-place edit)`);
process.exit(0);
