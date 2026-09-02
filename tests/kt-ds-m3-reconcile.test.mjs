#!/usr/bin/env node
// kt-ds-m3-reconcile · K-DS-GUARD · LÔ 0 · 0.b · M3 (guard ≡ survey) vòng 3.
//
// SOURCE: K-DS_EXECUTOR §DS-3 · LÔ 0 · 0.b · §P-3 (M3 lệch lần đầu là KỲ VỌNG, max 3 vòng)
//        · K-DS_PLAN §2.2 M3 · MASTER phán ca 9 · 03/09 "Phán ca 9 · LÔ 0-S" (Q5-B)
//        + vòng 3 add: UI_LAW §6 NỢ-02 · D329 — an "expected" residual must be a
//        RUNNABLE VERIFIED exemption, not a note. For g25b's cat 2e-dup-selector
//        each extra survey row is verified via the shared CSS scope parser
//        (tests/_lib/css-scope.mjs); cross-scope dup ⇒ EXEMPT (Ⓜ-D2 A semantic);
//        same-scope ⇒ real residual, listed for MASTER's ruling.
//
// This test is a THIN RUNNER. The map + keying rules live in the pure-data module
// `tests/_lib/kt-ds-m3-map.mjs` (SOURCE: MASTER queue-add · 03/09 · so DS-4's
// counter and any other reader can `import` them without triggering a report
// run + process.exit at import time). L-02 preserved: single source of truth for
// GUARD_TO_SURVEY_CATS, CLASS_CAT, extractors, gates, keyForCat.
//
// The re-exports below keep older consumers that already `import` from THIS file
// working without change while the map lives in the shared module.
//
// Reads ds-derivation.ndjson (LANDED entries) and ds-survey.ndjson (findings)
// side by side, and for each landed KHUNG guard prints THREE NUMBERS:
//   guard-red  · size of guard's baseline (union of class-cat keys + content-cat keys)
//   survey     · size of (survey rows matching guard's mapped `cat`) reduced by same keying
//   delta      · missing = in guard not in survey · extra = vice versa
//
// Doc repo colocated ⇒ FULL reconcile. Doc repo missing (CI-shape environment) ⇒
// SKIP with return, same idiom as tests/kt-ds-derivation.test.mjs FIX-1 (282c79d).
//
// This test never mutates ndjson (that's `-95`'s DS-2 lô 7 scope) — it reports only.
// It never regenerates a baseline. Mismatches are captured for MASTER's ruling.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadBaseline } from './_lib/ratchet.mjs';
import {
  GUARD_TO_SURVEY_CATS,
  CLASS_CAT,
  CLASS_CAT_EXTRACT,
  CONTENT_CAT_GATE,
  normVal,
  extOf,
  readSourceLine,
  keyForCat,
} from './_lib/kt-ds-m3-map.mjs';
import { verify2eDupExempt } from './_lib/css-scope.mjs';

// Legacy re-exports so any consumer that already imports from this file keeps
// working while the source of truth lives in _lib/kt-ds-m3-map.mjs.
export {
  GUARD_TO_SURVEY_CATS,
  CLASS_CAT,
  CLASS_CAT_EXTRACT,
  CONTENT_CAT_GATE,
  normVal,
  extOf,
  readSourceLine,
  keyForCat,
};

const TAG = '[kt-ds-m3-reconcile · 0.b · M3 vòng 3]';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');
const BASELINE_DIR = resolve(REPO_ROOT, 'tests', '__baselines__');
const WORKSPACE_ROOT = resolve(REPO_ROOT, '..');
const DOC_KY_DIR = resolve(WORKSPACE_ROOT, 'plans', '20260829-lkcrm-v2');
const NDJSON_DERIVATION = resolve(DOC_KY_DIR, '_survey', 'ds-derivation.ndjson');
const NDJSON_SURVEY = resolve(DOC_KY_DIR, '_survey', 'ds-survey.ndjson');

function main() {
  // ── Doc-repo colocated? FIX-1 idiom · SKIP with return (no process.exit) ──
  if (!existsSync(NDJSON_DERIVATION) || !existsSync(NDJSON_SURVEY)) {
    console.log(`${TAG} SKIPPED · doc repo not colocated (CI environment) · full M3 vòng 2 runs only when doc repo present alongside code repo`);
    console.log(`${TAG} details: derivation=${existsSync(NDJSON_DERIVATION) ? 'present' : 'MISSING'} survey=${existsSync(NDJSON_SURVEY) ? 'present' : 'MISSING'}`);
    return 0;
  }

  // ── Load survey rows into per-cat arrays (preserve `current` field) ─────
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

  // ── Report per guard ────────────────────────────────────────────────────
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
    const surveyKeys = new Set();
    for (const c of cats) {
      const surveyRows = surveyByCat.get(c) || [];
      for (const r of surveyRows) {
        const k = keyForCat(c, r.file, r.line, r.current, REPO_ROOT);
        if (k) surveyKeys.add(k);
      }
    }
    const guardKeys = new Set();
    for (const hit of guardHits) {
      const idx = hit.lastIndexOf(':');
      if (idx < 0) continue;
      const file = hit.slice(0, idx);
      const line = Number(hit.slice(idx + 1));
      if (!Number.isFinite(line)) continue;
      for (const c of cats) {
        const k = keyForCat(c, file, line, null, REPO_ROOT);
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

  console.log(`${TAG} vòng 3 · reconciled ${Object.keys(GUARD_TO_SURVEY_CATS).length} landed KHUNG guards · key = class-cat drop-line + content-cat line-content · g25b extras verified via scope parser`);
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

  // ── g25b vòng 3 · verified exemption for 2e-dup-selector extras ─────────
  // For every survey extra of cat 2e-dup-selector, parse the CSS file and check
  // if the selector's occurrences sit in ≥2 different at-rule scopes (Ⓜ-D2 A
  // semantic · cross-media dup ⇒ EXEMPT) or all in one scope (real gap ⇒ residual).
  // Prints: extra_raw · exempt_verified · residual. residual > 0 ⇒ MASTER ruling.
  const g25bRow = rows.find((r) => r.slug === 'g25b-dup-selector');
  if (g25bRow && g25bRow.extra > 0) {
    console.log(`\n${TAG} g25b vòng 3 · verify each extra survey row via shared CSS scope parser (tests/_lib/css-scope.mjs)`);
    // Rebuild the extra set (need full rows, not just keys, so we can re-verify)
    const surveyRows = surveyByCat.get('2e-dup-selector') || [];
    const guardKeysForG25b = new Set();
    const g25bBaseline = existsSync(resolve(BASELINE_DIR, 'kt-ds-g25b-dup-selector.txt'))
      ? loadBaseline(resolve(BASELINE_DIR, 'kt-ds-g25b-dup-selector.txt'))
      : new Set();
    for (const hit of g25bBaseline) {
      const idx = hit.lastIndexOf(':');
      if (idx < 0) continue;
      const file = hit.slice(0, idx);
      const line = Number(hit.slice(idx + 1));
      const k = keyForCat('2e-dup-selector', file, line, null, REPO_ROOT);
      if (k) guardKeysForG25b.add(k);
    }
    const cssTextByFile = new Map();
    // Count by UNIQUE key (matches table's Δ extra), not by raw row (duplicate
    // survey rows collapse into one content-line key so the "22" here matches
    // the reported extra column exactly).
    const seenKeys = new Set();
    let extraRaw = 0, exemptVerified = 0;
    const residual = [];
    for (const r of surveyRows) {
      const k = keyForCat('2e-dup-selector', r.file, r.line, r.current, REPO_ROOT);
      if (!k || guardKeysForG25b.has(k)) continue; // in intersection · not extra
      if (seenKeys.has(k)) continue; // duplicate content-line key · verify once
      seenKeys.add(k);
      extraRaw += 1;
      let css = cssTextByFile.get(r.file);
      if (css === undefined) {
        const abs = resolve(REPO_ROOT, r.file);
        css = existsSync(abs) ? readFileSync(abs, 'utf8') : null;
        cssTextByFile.set(r.file, css);
      }
      if (!css) { residual.push({ file: r.file, line: r.line, current: r.current, reason: 'source file missing' }); continue; }
      const result = verify2eDupExempt(r, css);
      if (result.exempt) {
        exemptVerified += 1;
      } else {
        residual.push({ file: r.file, line: r.line, current: r.current, reason: result.reason, scopes: result.scopes });
      }
    }
    console.log(`${TAG} g25b vòng 3: extra_raw=${extraRaw} · exempt_verified=${exemptVerified} · residual=${extraRaw - exemptVerified}`);
    if (residual.length > 0) {
      console.log(`${TAG} residual rows (need MASTER ruling · not exempt by Ⓜ-D2 A semantic):`);
      for (const r of residual) {
        const s = r.scopes ? ` · scopes=${JSON.stringify(r.scopes)}` : '';
        console.log(`  · ${r.file}:${r.line} · ${r.current} · reason=${r.reason}${s}`);
      }
    } else {
      console.log(`${TAG} g25b vòng 3 · residual=0 · every 2e-dup-selector extra verified as Ⓜ-D2 A semantic cross-scope dup (EXEMPT).`);
    }
  }

  // Vòng lệch is EXPECTED (§P-3) — this test always exits 0 as a reporter.
  console.log(`\n${TAG} PASS · vòng 3 report emitted · residual (if any) is MASTER's ruling per §P-3 (max 3 vòng)`);
  return 0;
}

// Only run the report when this file is invoked directly (e.g. `node tests/kt-ds-m3-reconcile.test.mjs`
// or by the npm-test runner). Importing this module (from another test, DS-4's counter, etc.)
// does NOT trigger the report — pure data + helpers come via ./_lib/kt-ds-m3-map.mjs, which is
// side-effect-free by construction. Guarded so `node -e "import(...)"` (no argv[1]) works too.
const invokedAsMain = typeof process.argv[1] === 'string'
  && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedAsMain) {
  const code = main();
  process.exit(code);
}
