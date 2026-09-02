#!/usr/bin/env node
// kt-ds-m3-reconcile · K-DS-GUARD · LÔ 0 · 0.b · M3 (guard ≡ survey) vòng 1.
//
// SOURCE: K-DS_EXECUTOR §DS-3 · LÔ 0 · 0.b · §P-3 (M3 lệch lần đầu là KỲ VỌNG, max 3 vòng)
//        · K-DS_PLAN §2.2 M3 · MASTER B+ addendum (G-25b parser fix, then re-reconcile).
//
// Reads ds-derivation.ndjson (LANDED entries) and ds-survey.ndjson (findings) side by
// side, and for each landed KHUNG guard prints THREE NUMBERS:
//   guard-red  · size of (baseline ∪ current hits) file:line set
//   survey     · size of (survey rows matching guard's mapped `cat`) file:line set
//   delta      · symmetric difference (missing = in guard not in survey · extra = vice versa)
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

const TAG = '[kt-ds-m3-reconcile · 0.b · M3 vòng 1]';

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
export const GUARD_TO_SURVEY_CATS = Object.freeze({
  'g19b-zindex-manual':     Object.freeze(['1l-zindex', '1l-zindex-css']),
  'g24b-classname-override': Object.freeze([]),
  'g24c-template-ternary':  Object.freeze([]),
  'g25-important':          Object.freeze(['2c-important']),
  'g25b-dup-selector':      Object.freeze(['2e-dup-selector']),
  'g27-dark-variant':       Object.freeze([]),
  'g28-focus-within':       Object.freeze([]),
  'g29b-space-size':        Object.freeze([]),
  'g30b-data-aria':         Object.freeze([]),
  'r8-exemptions':          Object.freeze([]),
  'r15-system-extension':   Object.freeze([]),
  'render-viewports':       Object.freeze([]), // G-R* — render-time, no static survey
});

// ── Doc-repo colocated? FIX-1 idiom ─────────────────────────────────────────
if (!existsSync(NDJSON_DERIVATION) || !existsSync(NDJSON_SURVEY)) {
  console.log(`${TAG} SKIPPED · doc repo not colocated (CI environment) · full M3 vòng 1 runs only when doc repo present alongside code repo`);
  console.log(`${TAG} details: derivation=${existsSync(NDJSON_DERIVATION) ? 'present' : 'MISSING'} survey=${existsSync(NDJSON_SURVEY) ? 'present' : 'MISSING'}`);
  process.exit(0);
}

// ── Load survey rows into per-cat file:line sets ────────────────────────────
const surveyByCat = new Map();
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
    const key = `${obj.file.replace(/\\/g, '/')}:${obj.line}`;
    if (!surveyByCat.has(cat)) surveyByCat.set(cat, new Set());
    surveyByCat.get(cat).add(key);
  }
}

// ── Report per guard ────────────────────────────────────────────────────────
const rows = [];
let overallExtra = 0;
let overallMissing = 0;
for (const [slug, cats] of Object.entries(GUARD_TO_SURVEY_CATS)) {
  const baselineFile = resolve(BASELINE_DIR, `kt-ds-${slug}.txt`);
  const guardRed = existsSync(baselineFile) ? loadBaseline(baselineFile) : new Set();
  if (cats.length === 0) {
    rows.push({ slug, guardRed: guardRed.size, survey: null, missing: null, extra: null, note: 'no direct survey cat (K-DS-only structural guard)' });
    continue;
  }
  // Union survey findings across mapped cats
  const surveySet = new Set();
  for (const c of cats) {
    const s = surveyByCat.get(c);
    if (s) for (const k of s) surveySet.add(k);
  }
  let missing = 0;
  let extra = 0;
  const missingSample = [];
  const extraSample = [];
  for (const r of guardRed) {
    if (!surveySet.has(r)) { missing += 1; if (missingSample.length < 5) missingSample.push(r); }
  }
  for (const s of surveySet) {
    if (!guardRed.has(s)) { extra += 1; if (extraSample.length < 5) extraSample.push(s); }
  }
  overallMissing += missing;
  overallExtra += extra;
  rows.push({ slug, guardRed: guardRed.size, survey: surveySet.size, missing, extra, missingSample, extraSample, cats: [...cats].join(',') });
}

console.log(`${TAG} vòng 1 · reconciled ${Object.keys(GUARD_TO_SURVEY_CATS).length} landed KHUNG guards`);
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

// Emit the first few missing/extra samples per guard for MASTER's ruling in vòng 2/3.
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

// Vòng 1 lệch is EXPECTED (§P-3) — the test itself always exits 0 as a "reporter" test.
// MASTER decides at ruling time whether the delta is guard THIẾU (add coverage), guard
// THỪA (fix guard or add survey rows in doc-repo — not from this session), or FP.
console.log(`\n${TAG} PASS · vòng 1 report emitted · delta interpretation is MASTER's per §P-3 (max 3 vòng)`);
process.exit(0);
