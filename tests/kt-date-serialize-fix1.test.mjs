// §DATE-SERIALIZE-FIX-1 (2026-08-29) — source-truth guard: 3 payload type
// fields structurally strip `fromDate`/`toDate` at the client boundary.
//
// Bối cảnh: Next.js `unstable_cache` serialises Date → ISO string across the
// RSC boundary (memory feedback_unstable_cache_serializes_date_to_string_client_coerce
// HARD). Any client consumer that receives a cached payload and calls
// `.getTime()` / `.getUTCFullYear()` / `.toISOString()` on a Date-typed field
// throws TypeError — K2b v2 (`fb8c324`) proved this by crashing `/dashboard`.
// Root-cause class: `TimeframeRange` (src/lib/dashboard/timeframe.ts:120-127)
// embeds `fromDate: Date, toDate: Date` and is reused in 3 cached payload
// fields — a shape trap that any future author can trip.
//
// Fix class: at the payload seam, narrow the type to
// `Omit<TimeframeRange, 'fromDate' | 'toDate'>` so TypeScript refuses to hand
// the Date form to a client consumer. Producer keeps building the full
// `TimeframeRange` at runtime; the seam only narrows what the consumer sees.
//
// 3 assertions (A1-A3), one per stripped field · every assertion has a
// dedicated red-turning mutation (Ⓜ1-Ⓜ3 · D177/D281) exercised in V4-Ⓜ.
// Guard reads the REAL source files (feedback_test_guard_reads_source HARD).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DASHBOARD_TYPES = join(ROOT, 'src', 'lib', 'dashboard', 'types.ts');
const COCKPIT_TYPES   = join(ROOT, 'src', 'lib', 'cockpit', 'types.ts');

const DASH = readFileSync(DASHBOARD_TYPES, 'utf8');
const COCK = readFileSync(COCKPIT_TYPES, 'utf8');

// Match pattern — allow single OR double quotes around 'fromDate'/'toDate' and
// tolerate variable inner spacing (formatters may collapse whitespace).
const OMIT_RE = /Omit<\s*TimeframeRange\s*,\s*['"]fromDate['"]\s*\|\s*['"]toDate['"]\s*>/;

// A1 · DashboardV1Payload.timeframeRange (line 344 at 979a3bf) is stripped.
test('DATE-SERIALIZE-FIX-1 · A1 · DashboardV1Payload.timeframeRange strips fromDate|toDate at payload seam', () => {
  const m = DASH.match(/^\s*timeframeRange\s*:\s*([^;]+);/m);
  assert.ok(m, 'DashboardV1Payload.timeframeRange field must exist in src/lib/dashboard/types.ts');
  assert.match(m[1], OMIT_RE,
    `DashboardV1Payload.timeframeRange MUST be Omit<TimeframeRange, 'fromDate' | 'toDate'> — got: ${m[1].trim()}`);
});

// A2 · DashboardV1Payload.compare.range (line 393 at 979a3bf) is stripped.
test('DATE-SERIALIZE-FIX-1 · A2 · DashboardV1Payload.compare.range strips fromDate|toDate at payload seam', () => {
  // Anchor on the `compare?: { … range: … }` block so we don't match unrelated
  // `range:` fields elsewhere in the file.
  const block = DASH.match(/compare\?\s*:\s*\{[\s\S]*?\}/);
  assert.ok(block, 'DashboardV1Payload.compare?: { … } block must exist in src/lib/dashboard/types.ts');
  const m = block[0].match(/^\s*range\s*:\s*([^;]+);/m);
  assert.ok(m, 'DashboardV1Payload.compare.range field must exist inside compare block');
  assert.match(m[1], OMIT_RE,
    `DashboardV1Payload.compare.range MUST be Omit<TimeframeRange, 'fromDate' | 'toDate'> — got: ${m[1].trim()}`);
});

// A3 · CockpitScope.range (line 31 at 979a3bf) is stripped.
// (CockpitPayload.scope: CockpitScope · CockpitScope.range is the seam.)
test('DATE-SERIALIZE-FIX-1 · A3 · CockpitScope.range strips fromDate|toDate at payload seam', () => {
  const m = COCK.match(/^\s*range\s*:\s*([^;]+);/m);
  assert.ok(m, 'CockpitScope.range field must exist in src/lib/cockpit/types.ts');
  assert.match(m[1], OMIT_RE,
    `CockpitScope.range MUST be Omit<TimeframeRange, 'fromDate' | 'toDate'> — got: ${m[1].trim()}`);
});

// A4 · TimeframeRange source-of-truth stays intact (internal ctx keeps Date
// form — the seam narrows only the payload, not the underlying type).
test('DATE-SERIALIZE-FIX-1 · A4 · TimeframeRange source type keeps fromDate|toDate (internal ctx unchanged)', () => {
  const TF_PATH = join(ROOT, 'src', 'lib', 'dashboard', 'timeframe.ts');
  const TF = readFileSync(TF_PATH, 'utf8');
  assert.match(TF, /export\s+type\s+TimeframeRange\s*=\s*\{[\s\S]*?fromDate\s*:\s*Date\s*;[\s\S]*?toDate\s*:\s*Date\s*;[\s\S]*?\}/,
    'src/lib/dashboard/timeframe.ts MUST still define TimeframeRange with fromDate:Date and toDate:Date — the narrowing lives at the payload seam, not on the source type');
});
