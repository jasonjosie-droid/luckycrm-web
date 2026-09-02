#!/usr/bin/env node
// kt-ds-m3-reconcile · K-DS-GUARD · LÔ 0 · 0.b · M3 (guard ≡ survey) vòng 2.
//
// SOURCE: K-DS_EXECUTOR §DS-3 · LÔ 0 · 0.b · §P-3 (M3 lệch lần đầu là KỲ VỌNG, max 3 vòng)
//        · K-DS_PLAN §2.2 M3 · MASTER phán ca 9 · 03/09 "Phán ca 9 · LÔ 0-S" (Q5-B):
//        class-based cats reconcile by `${cat}::${file}::${norm(value)}` with LINE IGNORED
//        (survey pass-A ghi dòng utility · pass-B ghi dòng mở JSX ⇒ một phát hiện thành hai
//        hàng survey · khoá này pair chúng về một); globals.css cats reconcile by NỘI DUNG
//        dòng (drift-tolerant to line shift). CLASS_CAT list ported verbatim from
//        HANDOFF_worker-07-DS-4.md §2 (worker `-07` recommendation, MASTER accepted at
//        phán ca 9 for M3-side reconcile; DS-4 sweep-side keyOf refactor stays parked).
//
// Reads ds-derivation.ndjson (LANDED entries) and ds-survey.ndjson (findings) side by
// side, and for each landed KHUNG guard prints THREE NUMBERS:
//   guard-red  · size of guard's baseline (union of class-cat keys + content-cat keys)
//   survey     · size of (survey rows matching guard's mapped `cat`) reduced by same keying
//   delta      · missing = in guard not in survey · extra = vice versa
//
// Guard ↔ survey `cat` map is a SINGLE export so future rounds and DS-4 lô A can
// consume the same table (L-02 — no second copy).
//
// Doc repo colocated ⇒ FULL reconcile. Doc repo missing (CI-shape environment) ⇒
// SKIP exit 0, same idiom as tests/kt-ds-derivation.test.mjs FIX-1 (282c79d).
//
// This test never mutates ndjson (that's `-95`'s DS-2 lô 7 scope) — it reports only.
// It never regenerates a baseline. Mismatches are captured for MASTER's ruling.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBaseline } from './_lib/ratchet.mjs';

const TAG = '[kt-ds-m3-reconcile · 0.b · M3 vòng 2]';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');
const BASELINE_DIR = resolve(REPO_ROOT, 'tests', '__baselines__');
const WORKSPACE_ROOT = resolve(REPO_ROOT, '..');
const DOC_KY_DIR = resolve(WORKSPACE_ROOT, 'plans', '20260829-lkcrm-v2');
const NDJSON_DERIVATION = resolve(DOC_KY_DIR, '_survey', 'ds-derivation.ndjson');
const NDJSON_SURVEY = resolve(DOC_KY_DIR, '_survey', 'ds-survey.ndjson');

// ── Guard ↔ survey `cat` map (SINGLE export · L-02) ─────────────────────────
// Maps each landed KHUNG guard to zero-or-more ds-survey.ndjson `cat` slugs.
// [] means "no direct survey category" (guard measures a K-DS-only structural
// invariant; M3 reconcile is not meaningful, will print N/A).
// NB: slugs match the actual on-disk basename `tests/__baselines__/kt-ds-<slug>.txt`
// which is `g19b` (no hyphen between letter and digit), not `g-19b`. Same convention
// as the guard test file names (kt-ds-g19b-zindex-manual.test.mjs).
//
// G-02 alias · NGƯỠNG LÔ 0 vòng 2 · 0.c β (MASTER phán ca 9 · 03/09):
// G-02 (shadow · S-12 · DR-08 · DR-31) has its canonical scanner at
// `tests/kt-ui-law.test.mjs` (with `SHADOW_ALLOWLIST` + `ui-law-g02-shadow.txt`
// baseline). DRV-02 recognises it via `GUARD_ALIAS = { 'G-02': 'kt-ui-law.test.mjs' }`
// in tests/kt-ds-derivation.test.mjs. NO `kt-ds-g02*.test.mjs` file is created
// (L-02 — no second scanner) and no entry for G-02 appears in this map because
// G-02's cat-side reconcile lives in kt-ui-law's own baseline; adding it here
// would fork the source of truth for shadow coverage.
//
// g25b · 2e-dup-selector note (Ⓜ-D2 A semantic · MASTER_ADJUDICATIONS §2 +
// phán ca 9 · 03/09): survey rollup rows record the FIRST occurrence per file
// with a summary like ".th-workspace ×2 lines 4,517"; guard records intra-scope
// 2nd+ dups (correct A semantic). Content-line pairing (below) tolerates line
// shifts but does NOT collapse the shape difference — a non-zero delta for
// g25b is EXPECTED and part of the Ⓜ-D2 record, not a coverage gap. The
// cross-media-query dups postcss counts (B semantic) stay OUT per Jason phán;
// scan/merge.mjs is not edited (5C parked per BLIND_ZONES §3).
export const GUARD_TO_SURVEY_CATS = Object.freeze({
  'g19b-zindex-manual':      Object.freeze(['1l-zindex', '1l-zindex-css']),
  'g24b-classname-override': Object.freeze([]),
  'g24c-template-ternary':   Object.freeze([]),
  'g25-important':           Object.freeze(['2c-important']),
  'g25b-dup-selector':       Object.freeze(['2e-dup-selector']),
  'g27-dark-variant':        Object.freeze([]),
  'g28-focus-within':        Object.freeze([]),
  'g29b-space-size':         Object.freeze([]),
  'g30b-data-aria':          Object.freeze([]),
  'r8-exemptions':           Object.freeze([]),
  'r15-system-extension':    Object.freeze([]),
  'render-viewports':        Object.freeze([]), // G-R* — render-time, no static survey
});

// ── CLASS_CAT · line-dropped keying for class-based survey cats ─────────────
// Verbatim from plans/_ship-reports/20260829-lkcrm-v2/HANDOFF_worker-07-DS-4.md §2
// (worker `-07`'s M3 keyOf refactor recommendation). MASTER accepted for the
// reconcile side at phán ca 9 · 03/09 (Q5-B). scan/merge.mjs sweep-side keyOf
// stays parked.
export const CLASS_CAT = Object.freeze(new Set([
  '1h-fontsize-arbitrary', '1i-fontweight-class',
  '1j-lineheight-class',   '1k-letterspacing-class',
  '1l-zindex',             '1m-radius-class',
  '1n-shadow-class',       '1n-ring-backdoor',
  '1o-opacity-class',      '1p-spacing-arbitrary',
  '6b-transition-class',   '6b-animate-class',
  '6c-hover-pseudo',       '6c-focus-pseudo', '6c-active-pseudo',
]));

// Per-class-cat value extractor. Runs against a source line (trimmed) and returns
// the matched substring (used for the `norm(value)` key component). If the line
// does not contain the cat's pattern, returns null — the hit is NOT in this cat.
// Only cats with a currently-landed guard need an extractor here; unrecognised
// cats return null (skip on guard side; survey side falls back to r.current).
const CLASS_CAT_EXTRACT = Object.freeze({
  '1l-zindex': (line) => {
    // Same three shapes the g19b guard catches for .tsx/.ts (Tailwind arbitrary,
    // Tailwind bare, inline zIndex:); the CSS shape lives in cat 1l-zindex-css.
    const m = line.match(/(-?z-\[\d+(?:\.\d+)?(?:px)?\]|(?:^|[^\w-])-?z-(?:auto|\d+)(?![\w-])|\bzIndex\s*:\s*(?:\d+|['"`]?\d+px['"`]?))/);
    if (!m) return null;
    // If the bare form matched with a boundary prefix, strip it off.
    return m[1].replace(/^[^-\w]/, '').trim();
  },
});

// Content-cat gate: per-cat (extension allowlist + optional line-pattern) that
// says whether a given (file, source-line) pair BELONGS to this cat. Gates the
// guard side so a .tsx z-index hit is not double-counted as both 1l-zindex and
// 1l-zindex-css. Also applied to the survey side for symmetry.
const CONTENT_CAT_GATE = Object.freeze({
  '1l-zindex-css':   { ext: Object.freeze(new Set(['.css'])), rx: /\bz-index\s*:/i },
  '2c-important':    { ext: Object.freeze(new Set(['.css'])), rx: /!important/ },
  '2e-dup-selector': { ext: Object.freeze(new Set(['.css'])), rx: null }, // dup is cross-line, no per-line rx
});

function normVal(v) { return String(v || '').replace(/\s+/g, '').toLowerCase(); }
function extOf(fileRel) { const m = /\.\w+$/.exec(fileRel); return m ? m[0].toLowerCase() : ''; }

function readSourceLine(fileRel, line) {
  const abs = resolve(REPO_ROOT, fileRel);
  if (!existsSync(abs)) return null;
  try {
    const src = readFileSync(abs, 'utf8').split('\n');
    return (src[line - 1] || '').trim();
  } catch { return null; }
}

// Given a cat + (file, line, currentValue?), produce the key used for that cat's
// reconcile. `currentValue` is provided on the survey side (from `r.current`),
// null on the guard side (must be extracted from source).
//   CLASS_CAT     : `${cat}::${file}::${norm(value)}` — line dropped, pair pass-A/pass-B
//                   Guard-side skips if CLASS_CAT_EXTRACT[cat] returns null
//                   (source line does not carry the cat's pattern).
//   non-CLASS_CAT : `${cat}::${file}::${norm(source-line-content)}` — line-shift-tolerant
//                   Skips if CONTENT_CAT_GATE[cat] rejects (file ext or per-line rx).
// Returns null if the (cat, file, line) trio is not in this cat, so the caller
// can skip silently.
function keyForCat(cat, fileRel, line, currentValue) {
  const f = fileRel.replace(/\\/g, '/');
  if (CLASS_CAT.has(cat)) {
    let value = currentValue;
    if (!value) {
      const src = readSourceLine(f, line);
      if (!src) return null;
      const extractor = CLASS_CAT_EXTRACT[cat];
      if (!extractor) return null; // no extractor · guard side cannot classify
      value = extractor(src);
      if (!value) return null;      // line does not carry cat's pattern
    }
    return `${cat}::${f}::${normVal(value)}`;
  }
  // Content-cat: apply the per-cat gate (file ext + optional line rx).
  const gate = CONTENT_CAT_GATE[cat];
  if (gate) {
    if (!gate.ext.has(extOf(f))) return null;
  }
  const src = readSourceLine(f, line);
  if (!src) return null;
  if (gate && gate.rx && !gate.rx.test(src)) return null;
  return `${cat}::${f}::${normVal(src)}`;
}

// ── Doc-repo colocated? FIX-1 idiom ─────────────────────────────────────────
if (!existsSync(NDJSON_DERIVATION) || !existsSync(NDJSON_SURVEY)) {
  console.log(`${TAG} SKIPPED · doc repo not colocated (CI environment) · full M3 vòng 2 runs only when doc repo present alongside code repo`);
  console.log(`${TAG} details: derivation=${existsSync(NDJSON_DERIVATION) ? 'present' : 'MISSING'} survey=${existsSync(NDJSON_SURVEY) ? 'present' : 'MISSING'}`);
  process.exit(0);
}

// ── Load survey rows into per-cat arrays (preserve `current` field) ─────────
const surveyByCat = new Map(); // Map<cat, Array<{file, line, current}>>
{
  const raw = readFileSync(NDJSON_SURVEY, 'utf8');
  for (const line of raw.split('\n')) {
    const s = line.trim();
    if (!s || s.startsWith('#')) continue;
    let obj;
    try { obj = JSON.parse(s); } catch { continue; }
    if (!obj || typeof obj !== 'object') continue;
    if (typeof obj.file !== 'string' || typeof obj.line !== 'number') continue;
    const cat = obj.cat || 'unknown';
    if (!surveyByCat.has(cat)) surveyByCat.set(cat, []);
    surveyByCat.get(cat).push({ file: obj.file, line: obj.line, current: obj.current || '' });
  }
}

// ── Report per guard ────────────────────────────────────────────────────────
const rows = [];
let overallExtra = 0;
let overallMissing = 0;
for (const [slug, cats] of Object.entries(GUARD_TO_SURVEY_CATS)) {
  const baselineFile = resolve(BASELINE_DIR, `kt-ds-${slug}.txt`);
  const guardHits = existsSync(baselineFile) ? loadBaseline(baselineFile) : new Set();
  if (cats.length === 0) {
    rows.push({ slug, guardRed: guardHits.size, survey: null, missing: null, extra: null, note: 'no direct survey cat (K-DS-only structural guard)' });
    continue;
  }
  // Build survey keys across all mapped cats
  const surveyKeys = new Set();
  for (const c of cats) {
    const surveyRows = surveyByCat.get(c) || [];
    for (const r of surveyRows) {
      const k = keyForCat(c, r.file, r.line, r.current);
      if (k) surveyKeys.add(k);
    }
  }
  // Build guard keys: try each cat's key shape against each guard hit.
  // A hit contributes to any cat whose extractor matches (typically exactly one).
  const guardKeys = new Set();
  for (const hit of guardHits) {
    const idx = hit.lastIndexOf(':');
    if (idx < 0) continue;
    const file = hit.slice(0, idx);
    const line = Number(hit.slice(idx + 1));
    if (!Number.isFinite(line)) continue;
    for (const c of cats) {
      const k = keyForCat(c, file, line, null);
      if (k) guardKeys.add(k);
    }
  }
  let missing = 0;
  let extra = 0;
  const missingSample = [];
  const extraSample = [];
  for (const g of guardKeys) {
    if (!surveyKeys.has(g)) { missing += 1; if (missingSample.length < 5) missingSample.push(g); }
  }
  for (const s of surveyKeys) {
    if (!guardKeys.has(s)) { extra += 1; if (extraSample.length < 5) extraSample.push(s); }
  }
  overallMissing += missing;
  overallExtra += extra;
  rows.push({
    slug,
    guardRed: guardKeys.size,
    survey: surveyKeys.size,
    missing, extra, missingSample, extraSample,
    cats: [...cats].join(','),
  });
}

console.log(`${TAG} vòng 2 · reconciled ${Object.keys(GUARD_TO_SURVEY_CATS).length} landed KHUNG guards · key = class-cat drop-line + content-cat line-content`);
console.log('  guard                            | guard-red | survey | Δ missing | Δ extra | note');
console.log('  ---------------------------------|-----------|--------|-----------|---------|-----');
for (const r of rows) {
  const s = r.survey == null ? '     N/A ' : String(r.survey).padStart(6);
  const m = r.missing == null ? '   N/A   ' : String(r.missing).padStart(8);
  const e = r.extra   == null ? '  N/A   '  : String(r.extra).padStart(6);
  const g = String(r.guardRed).padStart(9);
  const note = r.cats ? `cat=${r.cats}` : r.note;
  console.log(`  ${r.slug.padEnd(33)}| ${g} | ${s} | ${m}  | ${e} | ${note}`);
}
console.log(`${TAG} overall delta: missing=${overallMissing} extra=${overallExtra}`);

for (const r of rows) {
  if (r.missing && r.missing > 0) {
    console.log(`\n${TAG} sample MISSING for ${r.slug} (in guard, not in survey):`);
    for (const s of r.missingSample) console.log(`  · ${s}`);
    if (r.missing > r.missingSample.length) console.log(`  … and ${r.missing - r.missingSample.length} more`);
  }
  if (r.extra && r.extra > 0) {
    console.log(`\n${TAG} sample EXTRA for ${r.slug} (in survey, not in guard — potential guard THIẾU):`);
    for (const s of r.extraSample) console.log(`  · ${s}`);
    if (r.extra > r.extraSample.length) console.log(`  … and ${r.extra - r.extraSample.length} more`);
  }
}

// Vòng lệch is EXPECTED (§P-3) — this test always exits 0 as a reporter.
// MASTER decides at ruling time whether the delta is guard THIẾU, guard THỪA, or FP.
console.log(`\n${TAG} PASS · vòng 2 report emitted · delta interpretation is MASTER's per §P-3 (max 3 vòng)`);
process.exit(0);
