#!/usr/bin/env node
// kt-ds-g19b-zindex-manual · K-DS-GUARD (KHUNG) · G-19b
//
// SOURCE: §DS-3 BỔ SUNG G-19b · UI_LAW §1.3 S-10 z-index scale · DR-07 · DR-56 · MUI z-index rationale
// ("z-index acts as a browser-wide GLOBAL VALUE, must be centralised").
//
// LUẬT (G-19b): raw z-index numbers in .tsx/.ts are forbidden — z-index values MUST come
// from the --z-* token scale (--z-base|sticky|rail|appbar|drawer|dropdown|modal|toast|tooltip).
// 22 raw occurrences currently exist (per INTAKE §2 · 10 A∩B + 12 singleton) — baseline
// ratchet allows them until DS-4 lands the token scale, forbids NEW additions.
//
// Ⓜ RED→GREEN:
//   RED   · add `<div style={{ zIndex: 9999 }} />` or `<div className="z-[9999]">` to any .tsx
//   GREEN · remove the raw value and use `--z-*` token via CSS class

import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { loadBaseline, ratchet, writeBaseline } from './_lib/ratchet.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g19b-zindex-manual.txt');
const TAG = '[kt-ds-g19b-zindex-manual · G-19b]';

const EXTS = new Set(['.tsx', '.ts']);
const ROOTS = [join(ROOT, 'src', 'app'), join(ROOT, 'src', 'components')];
const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    let st; try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p);
    else if (EXTS.has(extname(name))) files.push(p);
  }
}
for (const r of ROOTS) if (readdirSync.length && dirExists(r)) walk(r);
function dirExists(p) { try { return statSync(p).isDirectory(); } catch { return false; } }

// Match: z-[Npx] · z-[N] · zIndex: N · zIndex:N · style attr z-index: N
const RX_TAILWIND_Z = /(?:^|[^\w-])z-\[\d+(?:\.\d+)?(?:px)?\]/;
const RX_INLINE_Z = /\bzIndex\s*:\s*(?:\d+|['"`]?\d+px['"`]?)/;
const RX_CSS_STYLE_Z = /style\s*=\s*\{\{[^}]*z-index\s*:\s*\d+/i;

const hits = new Set();
for (const f of files) {
  let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
  const scanned = stripComments(raw);
  const lines = scanned.split('\n');
  const rel = relative(ROOT, f).replace(/\\/g, '/');
  for (let i = 0; i < lines.length; i++) {
    if (RX_TAILWIND_Z.test(lines[i]) || RX_INLINE_Z.test(lines[i]) || RX_CSS_STYLE_Z.test(lines[i])) {
      hits.add(`${rel}:${i + 1}`);
    }
  }
}

export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

if (process.env.UPDATE_KT_DS_BASELINES === '1') {
  const n = writeBaseline(BASELINE, hits, 'G-19b · pre-existing raw z-index in .tsx/.ts; ratchet only', { rootDir: ROOT });
  console.log(`${TAG} baseline written · ${n} entries`); process.exit(0);
}
const baseline = loadBaseline(BASELINE);
const { newHits, fixed } = ratchet(hits, baseline);
if (fixed.length > 0) console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries`);
if (newHits.length > 0) {
  console.error(`\n${TAG} FAIL · ${newHits.length} new raw z-index outside baseline:`);
  for (const h of newHits) console.error(`  · ${h}`);
  console.error(`\n${TAG} Use --z-* token via CSS class instead. Nine tokens: base·sticky·rail·appbar·drawer·dropdown·modal·toast·tooltip (100-step interval so new layers can be inserted).\n`);
  process.exit(1);
}
console.log(`${TAG} PASS · scanned ${files.length} file · 0 new raw z-index · ${baseline.size} baseline`);
process.exit(0);
