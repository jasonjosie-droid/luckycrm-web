// §DATE-SERIALIZE-FIX-3 (2026-08-29) — source-truth guard: HeroW6.prevRange
// (seam #4 of the "TimeframeRange embedded in cached payload" class) is
// stripped at the payload seam AND its client consumer (HeroBigW6) uses the
// string-form null-guard + formatPeriodLabel now accepts the string shape.
//
// Bối cảnh: FIX-1 (7303e89) closed 3 of the 4 known payload seams. MẮT 4
// (MASTER `-b3`) adversarial sweep surfaced seam #4 = `HeroW6.prevRange` at
// `src/lib/dashboard/types.ts:65`. FIX-3 closes the class fully (4/4 seams).
// See project_kt_date_serialize_fix1_shipped memory for the M-1 finding trail.
//
// Client consumer at `src/app/(dash)/dashboard/widgets/HeroBigW6.tsx`
// previously checked `w6.prevRange?.fromDate && ?.toDate` (K2b-v2-FIX
// V2 null-guard) — after FIX-3 that check must move to `.from && .to`
// because the Omit narrow removes the Date fields at the payload seam.
// K2b-v2-FIX runtime coerce at :55-57 stays; Lối α extends the union with
// `{ from: string; to: string }` and adds one branch to construct Date
// from strings when the narrowed shape is passed in.
//
// 4 assertions · every assertion has a red-turning mutation (Ⓜ4-Ⓜ7 · D177/
// D281) exercised in V5-Ⓜ. Guard reads real source files
// (feedback_test_guard_reads_source HARD).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DASHBOARD_TYPES = join(ROOT, 'src', 'lib', 'dashboard', 'types.ts');
const HERO_BIG_W6     = join(ROOT, 'src', 'app', '(dash)', 'dashboard', 'widgets', 'HeroBigW6.tsx');

const DASH = readFileSync(DASHBOARD_TYPES, 'utf8');
const HERO = readFileSync(HERO_BIG_W6, 'utf8');

const OMIT_RE = /Omit<\s*TimeframeRange\s*,\s*['"]fromDate['"]\s*\|\s*['"]toDate['"]\s*>/;

// A1 · HeroW6.prevRange (line 65 at 57960bd before FIX-3) is stripped at
// the payload seam. HeroW6 has other Date-shaped fields (via K2b v2), but
// prevRange is the only one currently typed `TimeframeRange`. We anchor on
// the HeroW6 block so we do not accidentally match a `prevRange` elsewhere.
test('DATE-SERIALIZE-FIX-3 · A1 · HeroW6.prevRange strips fromDate|toDate at payload seam (seam #4 of class)', () => {
  const block = DASH.match(/export type HeroW6\s*=\s*\{[\s\S]*?\n\};/);
  assert.ok(block, 'HeroW6 type block must exist in src/lib/dashboard/types.ts');
  const m = block[0].match(/^\s*prevRange\?\s*:\s*([^;]+);/m);
  assert.ok(m, 'HeroW6.prevRange field must exist inside HeroW6 block');
  assert.match(m[1], OMIT_RE,
    `HeroW6.prevRange MUST be Omit<TimeframeRange, 'fromDate' | 'toDate'> — got: ${m[1].trim()}`);
});

// A2 · HeroBigW6 client consumer uses `.from && .to` string form for the
// null-guard (positive check · post-FIX-3 shape). This is the K2b-v2-FIX
// V2 null-guard intent preserved on the new string field names. Lối β
// bridge construction happens on the true branch (asserted by A4').
test('DATE-SERIALIZE-FIX-3 · A2 · HeroBigW6 uses `.from && .to` string null-guard before formatPeriodLabel', () => {
  assert.match(HERO, /isPrevMode\s*&&\s*w6\.prevRange\?\.from\s*&&\s*w6\.prevRange\?\.to\s*[\s\S]{0,120}\?\s*formatPeriodLabel\(/,
    'K2b-v2-FIX V2 null-guard intent preserved on `.from && .to` string fields (FIX-3 seam #4 shape · Lối β)');
});

// A3 · Negative regression — HeroBigW6 MUST NOT reintroduce the
// `.fromDate` / `.toDate` reference on w6.prevRange after FIX-3 (Omit strips
// those fields at the payload seam · reading them would return undefined
// and the null-guard would silently always short-circuit to "—").
test('DATE-SERIALIZE-FIX-3 · A3 · HeroBigW6 does NOT reference w6.prevRange?.fromDate or ?.toDate (negative regression)', () => {
  assert.doesNotMatch(HERO, /w6\.prevRange\?\.fromDate/,
    'HeroBigW6 must not reference w6.prevRange?.fromDate after FIX-3 (Omit strips the field)');
  assert.doesNotMatch(HERO, /w6\.prevRange\?\.toDate/,
    'HeroBigW6 must not reference w6.prevRange?.toDate after FIX-3 (Omit strips the field)');
});

// A4' · HeroBigW6 bridge-constructs `{ fromDate: new Date(...), toDate:
// new Date(...) }` from the narrowed prevRange string fields and hands
// formatPeriodLabel the existing 2-arm shape (Lối β · REWIND from Lối α ·
// MASTER `-b3` corrective decision · preserves landed K2b-v2-FIX A1/A2
// regex anchors on formatPeriodLabel body). Ⓜ that removes the bridge
// (reverts to pass-through) red-turns A4'. formatPeriodLabel body/signature
// unchanged — its assertions live in tests/kt-k2b-v2-fix.test.mjs A1/A2.
test('DATE-SERIALIZE-FIX-3 · A4 · HeroBigW6 bridge-constructs Date from prevRange strings before formatPeriodLabel (Lối β)', () => {
  // Anchor on the bridge object-literal handed to formatPeriodLabel: matches
  // `formatPeriodLabel({ fromDate: new Date(w6.prevRange.from), toDate: new Date(w6.prevRange.to) })`
  assert.match(HERO, /formatPeriodLabel\(\s*\{\s*fromDate:\s*new\s+Date\(w6\.prevRange\.from\)\s*,\s*toDate:\s*new\s+Date\(w6\.prevRange\.to\)\s*,?\s*\}\s*\)/,
    'HeroBigW6 must bridge-construct { fromDate: new Date(w6.prevRange.from), toDate: new Date(w6.prevRange.to) } and pass that to formatPeriodLabel (Lối β · preserves K2b-v2-FIX A1/A2 landed regex)');
});

// A5 · Source `TimeframeRange` at timeframe.ts:120-127 stays intact
// (internal ctx keeps Date form · same discipline as FIX-1 A4).
test('DATE-SERIALIZE-FIX-3 · A5 · TimeframeRange source type keeps fromDate|toDate (internal ctx unchanged · FIX-1 A4 parity)', () => {
  const TF_PATH = join(ROOT, 'src', 'lib', 'dashboard', 'timeframe.ts');
  const TF = readFileSync(TF_PATH, 'utf8');
  assert.match(TF, /export\s+type\s+TimeframeRange\s*=\s*\{[\s\S]*?fromDate\s*:\s*Date\s*;[\s\S]*?toDate\s*:\s*Date\s*;[\s\S]*?\}/,
    'src/lib/dashboard/timeframe.ts MUST still define TimeframeRange with fromDate:Date and toDate:Date — narrowing lives at the 4 payload seams, not on the source type');
});
