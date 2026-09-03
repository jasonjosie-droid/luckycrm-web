#!/usr/bin/env node
// kt-ds-g17b-easing · K-DS-GUARD (NGƯỠNG) · G-17b
//
// SOURCE: §DS-3 BỔ SUNG G-17b · L1-SPEC §1.9 (--ease-* 4-value scale) ·
//        K-DS_PLAN §9.1b DR-34 (Ant: "CẤM tự chế cubic-bezier · không khớp
//        thì dùng easeInOut và đi tiếp") + §9.1c DR-58 (MUI: easing đặt tên
//        theo Ý ĐỊNH) · K-DS_EXECUTOR "Phán ca 9 · LÔ 0-S" · #9 of 10.
//
// LUẬT (G-17b): every `cubic-bezier(a, b, c, d)` literal whose 4-tuple does
// not match one of the four declared easings is forbidden. Scale is the four
// tuples declared as --ease-* in globals.css:
//   --ease-standard  cubic-bezier(0.4, 0, 0.2, 1)   default (when unsure)
//   --ease-out       cubic-bezier(0.0, 0, 0.2, 1)   entering (decelerate)
//   --ease-in        cubic-bezier(0.4, 0, 1, 1)     leaving (no decel)
//   --ease-sharp     cubic-bezier(0.4, 0, 0.6, 1)   may reverse any moment
//
// Scanned surface: any `cubic-bezier(<num>, <num>, <num>, <num>)` in .tsx/.ts/
// .css. The four tokens' own declarations in globals.css match on-scale and
// do not trigger. Named Tailwind easing classes (ease-standard/out/in/sharp
// via bridge) are handled by their var() lookup and are NOT parsed here —
// they contain no literal cubic-bezier() to scan.
//
// Ⓜ RED→GREEN (pure fn `extractOffScaleBeziers`):
//   RED   · `cubic-bezier(.1, .2, .3, .4)`              → hits=1 [{tuple:'0.1,0.2,0.3,0.4'}]
//   GREEN · `cubic-bezier(0.4, 0, 0.2, 1)` (--ease-standard)  → hits=0 []
//   RED   · `cubic-bezier(0.42, 0, 0.58, 1)` (Bootstrap default)  → hits=1
//   GREEN · `var(--ease-standard)`                       → hits=0 []
//
// Bootstrap baseline: whatever off-scale cubic-bezier literals exist in src.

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
const BASELINE = join(__dirname, '__baselines__', 'kt-ds-g17b-easing.txt');
const TAG = '[kt-ds-g17b-easing · G-17b]';

// Canonicalize a "a, b, c, d" (possibly with whitespace, leading `.`) into
// the string "a,b,c,d" with numeric normalization so `.1` and `0.1` are the
// same key.
function canonicalTuple(inside) {
  const parts = String(inside).split(',');
  if (parts.length !== 4) return null;
  const nums = parts.map(p => Number(p.trim()));
  if (nums.some(n => !Number.isFinite(n))) return null;
  return nums.join(',');
}

const FALLBACK_EASING_SCALE = new Set([
  '0.4,0,0.2,1',   // --ease-standard
  '0,0,0.2,1',     // --ease-out
  '0.4,0,1,1',     // --ease-in
  '0.4,0,0.6,1',   // --ease-sharp
]);
function loadEasingScale() {
  const globalsPath = join(SRC, 'app', 'globals.css');
  try {
    const raw = readFileSync(globalsPath, 'utf8');
    const scale = new Set();
    const rx = /--ease-[a-z0-9-]+\s*:\s*cubic-bezier\s*\(([^)]+)\)/gi;
    let m;
    while ((m = rx.exec(raw)) !== null) {
      const t = canonicalTuple(m[1]);
      if (t) scale.add(t);
    }
    if (scale.size === 0) return FALLBACK_EASING_SCALE;
    return scale;
  } catch { return FALLBACK_EASING_SCALE; }
}

// Pure fn: given a text (line or fragment), return
//   Array<{ index, match, tuple }>
// for every cubic-bezier() literal whose canonical tuple is NOT in `scale`.
// The token declarations in globals.css contain the canonical tuples and
// therefore never hit (they match themselves).
export function extractOffScaleBeziers(text, scale) {
  const s = scale || loadEasingScale();
  const out = [];
  const rx = /cubic-bezier\s*\(([^)]+)\)/gi;
  let m;
  while ((m = rx.exec(text)) !== null) {
    const t = canonicalTuple(m[1]);
    if (t == null) {
      out.push({ index: m.index, match: m[0], tuple: `INVALID:${m[1].trim()}` });
      continue;
    }
    if (!s.has(t)) out.push({ index: m.index, match: m[0], tuple: t });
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
  const scale = loadEasingScale();
  const files = [];
  const EXTS = new Set(['.tsx', '.ts', '.css']);
  (function walk(dir) {
    let entries; try { entries = readdirSync(dir); } catch { return; }
    for (const name of entries) {
      const p = join(dir, name);
      let st; try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) walk(p);
      else if (EXTS.has(extname(name).toLowerCase())) files.push(p);
    }
  })(SRC);

  const hits = new Set();
  for (const f of files) {
    let raw; try { raw = readFileSync(f, 'utf8'); } catch { continue; }
    const scanned = stripComments(raw);
    const lines = scanned.split('\n');
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    for (let i = 0; i < lines.length; i++) {
      const violations = extractOffScaleBeziers(lines[i], scale);
      if (violations.length > 0) hits.add(`${rel}:${i + 1}`);
    }
  }

  if (process.env.UPDATE_KT_DS_BASELINES === '1') {
    const n = writeBaseline(BASELINE, hits, 'G-17b · pre-existing cubic-bezier literals not matching --ease-* declared tuples (bootstrap = DS-4 red map · DR-34 Ant + DR-58 MUI)', { rootDir: ROOT });
    console.log(`${TAG} baseline written · ${n} entries`);
    process.exit(0);
  }
  const baseline = loadBaseline(BASELINE);
  const { newHits, fixed } = ratchet(hits, baseline);
  if (fixed.length > 0) {
    console.warn(`${TAG} baseline can be shrunk · ${fixed.length} entries — rerun with UPDATE_KT_DS_BASELINES=1 after DS-4 fixes`);
  }
  if (newHits.length > 0) {
    const scaleList = [...scale].map(t => `cubic-bezier(${t.replaceAll(',', ', ')})`).join('  ·  ');
    console.error(`\n${TAG} FAIL · ${newHits.length} new off-scale cubic-bezier literal(s) outside baseline (scanned ${files.length} file):`);
    for (const h of newHits.slice(0, 40)) console.error(`  · ${h}`);
    if (newHits.length > 40) console.error(`  … and ${newHits.length - 40} more`);
    console.error(`
${TAG} L1-SPEC §1.9 · DR-34 (Ant: no bespoke bezier) + DR-58 (MUI intent-named): easing scale is EXACTLY 4 tuples:
  ${scaleList}
Fix: replace the literal with \`var(--ease-standard|out|in|sharp)\`. When the tuple doesn't fit any of the 4, use --ease-standard (DR-34 default) rather than inventing a bezier.
`);
    process.exit(1);
  }
  console.log(`${TAG} PASS · scanned ${files.length} file · 0 new off-scale cubic-bezier · ${baseline.size} baseline`);
  process.exit(0);
}
