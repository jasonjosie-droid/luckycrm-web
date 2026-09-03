#!/usr/bin/env node
// kt-ds-orphan · K-DS-ARCH M4 · SOURCE: §DS-2 lô 6 · Phán ca 10 · scan src/**/*.{tsx,ts,css,mjs}
// INCLUDING src/styles/ds-layers.css (per §DS-2 spec).
//
// INVARIANT (M4): every --<name> declared in L1 / L2 / L3 has ≥1 consumer under src/.
//   Consumer = `var(--<name>)` reference in any .tsx, .ts, .css, or .mjs under src/,
//   INCLUDING the L3 block in src/styles/ds-layers.css itself (L2→L3 wiring counts).
//
// CURRENT REALITY: L3 landed dark (0 imports in src/); many L1/L2/L3 tokens have 0
// consumers until DS-4 lô A imports ds-layers.css and DS-4 lô B..F rewire components.
// Baseline ratchet lists today's orphans as accepted debt; NEW orphans are RED.
// Baseline SHRINKS as DS-4 rewires consumers (fixed → GREEN warn).
//
// Ⓜ RED→GREEN: add `--test-unused: 1;` at the tail of the L1 block ⇒ 1 new orphan ⇒ RED.
//              Remove it ⇒ GREEN.

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);
const ROOT       = join(__dirname, '..');
const GLOBALS    = join(ROOT, 'src', 'app', 'globals.css');
const DS_LAYERS  = join(ROOT, 'src', 'styles', 'ds-layers.css');
const BASELINE   = join(__dirname, '__baselines__', 'kt-ds-orphan.txt');
const TAG        = '[kt-ds-orphan · M4]';

const MARKERS = {
  L1: { begin: '/* ═══ K-DS L1 · PRIMITIVE · BẢN KHẮC · begin ═══ */', end: '/* ═══ K-DS L1 · PRIMITIVE · BẢN KHẮC · end ═══ */', file: GLOBALS },
  L2: { begin: '/* ═══ K-DS L2 · SEMANTIC · BẢN KHẮC · begin ═══ */',  end: '/* ═══ K-DS L2 · SEMANTIC · BẢN KHẮC · end ═══ */',  file: GLOBALS },
  L3: { begin: '/* ═══ K-DS L3 · COMPONENT · BẢN KHẮC · begin ═══ */', end: '/* ═══ K-DS L3 · COMPONENT · BẢN KHẮC · end ═══ */', file: DS_LAYERS },
};

// --- Extract declared token names from L1/L2/L3 blocks -------------------
// Return Map<name, {layer, file, line}> for reporting. Only capture DECLARATIONS
// `--<name>:` at start of a segment, NOT references `var(--<name>)`.
// Line number is the ABSOLUTE line in the file (1-indexed), so baseline keys
// `file:line` are unique per token.
function extractDeclarations() {
  const declared = new Map();  // name → { layer, file, line }
  for (const [layer, { begin, end, file }] of Object.entries(MARKERS)) {
    const src = readFileSync(file, 'utf8');
    const i = src.indexOf(begin);
    const j = src.indexOf(end);
    if (i < 0 || j < 0) continue;
    // Compute the absolute line number where the L<n> body begins
    const linesBefore = src.slice(0, i + begin.length).split('\n').length;
    const body = src.slice(i + begin.length, j);
    const bodyLines = body.split('\n');
    const relFile = relative(ROOT, file).replace(/\\/g, '/');
    for (let li = 0; li < bodyLines.length; li++) {
      const strippedLine = stripComments(bodyLines[li]);
      const re = /(?:^|[;\s{])(--[a-z0-9-]+)\s*:\s*[^;]/gi;
      let m;
      while ((m = re.exec(strippedLine)) !== null) {
        if (!declared.has(m[1])) {
          declared.set(m[1], { layer, file: relFile, line: linesBefore + li });
        }
      }
    }
  }
  return declared;
}

const declared = extractDeclarations();

// --- Scan src/**/*.{tsx,ts,css,mjs} INCLUDING ds-layers.css for var(--<name>) usage ---
const CONSUME_EXTS = new Set(['.tsx', '.ts', '.css', '.mjs']);
const SCAN_ROOTS = [join(ROOT, 'src')];
const consumers = new Map();  // name → count of consumer sites (across all files)
for (const name of declared.keys()) consumers.set(name, 0);

function walk(dir) {
  let entries; try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (CONSUME_EXTS.has(extname(name))) scan(p);
  }
}
function scan(file) {
  let raw; try { raw = readFileSync(file, 'utf8'); } catch { return; }
  const stripped = stripComments(raw);
  const re = /var\(\s*(--[a-z0-9-]+)/gi;
  let m;
  while ((m = re.exec(stripped)) !== null) {
    if (consumers.has(m[1])) consumers.set(m[1], consumers.get(m[1]) + 1);
  }
}
for (const r of SCAN_ROOTS) walk(r);

// --- Orphans: declared but 0 var() consumers anywhere under src/ ---------
// Key format: `<file>:<line>` (unique per declaration site so baseline pairs 1:1).
// Content column (after `·`) carries the token name + layer for human read.
const orphans = new Set();
for (const [name, count] of consumers.entries()) {
  if (count === 0) {
    const d = declared.get(name);
    orphans.add(`${d.file}:${d.line}`);
  }
}

// --- EXEMPTIONS · D329 · every entry with runnable verify() --------------
// The `--raw-cat-*` L1 §1.15 family exists as intermediate hex primitives; each is
// consumed by exactly one L2 §2.5 var() reference (--cat-<slot>-*: var(--raw-cat-<slot>-*)).
// If any `--raw-cat-<slot>-*` in L1 §1.15 has 0 consumers, that IS a real orphan (the
// L2 bridge got broken). So no exemption is needed for --raw-cat-* — the L2 bridge in
// globals.css keeps them alive. Sanity: verify L2 §2.5 block contains `var(--raw-cat-`.
export const EXEMPTIONS = [
  {
    id: 'l2-25-bridge-keeps-raw-cat-alive',
    condition: 'L2 §2.5 in globals.css bridges every --raw-cat-<slot>-* to the exported --cat-<slot>-* alias; deleting the bridge would orphan the raw primitives',
    verify: () => {
      const src = readFileSync(GLOBALS, 'utf8');
      // Must contain at least one bridge like `--cat-cyan-solid: var(--raw-cat-cyan-solid);`
      return /--cat-[a-z]+-[a-z-]+\s*:\s*var\(\s*--raw-cat-/.test(src);
    },
  },
];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

const hits = orphans;

if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'M4 · L1/L2/L3 tokens with 0 var() consumer in src/**/*.{tsx,ts,css,mjs}; ratchet only', { rootDir: ROOT });
  console.log(`${TAG} baseline written · ${n} entries`); process.exit(0);
}

const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
if (fixed.length > 0) console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries fixed (DS-4 rewired consumers) — rerun with UPDATE_KT_DS_BASELINES=1 to bump`);
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new orphan token(s) outside baseline (declared in L1/L2/L3 but 0 var() consumer under src/):`);
  const byKey = new Map();
  for (const [name, d] of declared.entries()) byKey.set(`${d.file}:${d.line}`, { name, layer: d.layer });
  for (const h of newHits) {
    const info = byKey.get(h);
    console.error(`  · ${h}${info ? ` · ${info.name} · declared in ${info.layer}` : ''}`);
  }
  console.error(`\n${TAG} A new orphan means a token was declared without any consumer, or a consumer was removed. Either wire a consumer under src/, or delete the declaration.`);
  process.exit(1);
}

console.log(`${TAG} PASS · ${declared.size} L1/L2/L3 tokens declared · ${orphans.size} orphan(s) in baseline · 0 new orphan`);
process.exit(0);
