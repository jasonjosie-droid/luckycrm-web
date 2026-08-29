// §DATE-SERIALIZE-FIX-2 (2026-08-29) — source-truth guard: defensive fmtDate
// coerce at the OfferCockpitView commission-by-period tag so a future author
// cannot trip the same class of trap FIX-1 closed at the payload seam.
//
// Bối cảnh: `CommByPeriod.lastReceivedAt: Date | null` (src/lib/cockpit/
// tab-view-loaders.ts:123) is consumed at src/components/cockpit/
// OfferCockpitView.tsx:429. Prior code called
// `c.lastReceivedAt.toISOString().slice(0, 10)` directly — MEDIUM
// brittle-assumption (audit report B): safe today (RSC + loader outside
// `unstable_cache` + Prisma Date), but the moment (a) loader is wrapped in
// `unstable_cache` OR (b) the view migrates to `'use client'`, the Date
// prototype is lost across the RSC boundary and `.toISOString()` throws
// TypeError (memory feedback_unstable_cache_serializes_date_to_string_client_coerce
// HARD).
//
// Fix: replace with `fmtDate(c.lastReceivedAt)` — the nhà chung helper
// (src/lib/format.ts:35-40) already accepts `string | Date | null | undefined`
// and is null-safe. Zero producer/type/loader change; 1 line of consumer code
// + 1 import.
//
// 2 assertions (A1-A2) · every assertion has a red-turning mutation
// (Ⓜ1-Ⓜ2 · D177/D281) striking the exact source artifact it names.
// Guard reads the REAL source files (feedback_test_guard_reads_source HARD).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const FORMAT_PATH   = join(ROOT, 'src', 'lib', 'format.ts');
const CONSUMER_PATH = join(ROOT, 'src', 'components', 'cockpit', 'OfferCockpitView.tsx');

const FORMAT   = readFileSync(FORMAT_PATH, 'utf8');
const CONSUMER = readFileSync(CONSUMER_PATH, 'utf8');

// A1 · fmtDate signature at src/lib/format.ts accepts `string | Date | null |
// undefined`. This is the contract that makes the defensive coerce safe —
// consumers can hand either a Date instance (server-side ctx pre-cache) or an
// ISO string (post-`unstable_cache` deserialise) and the helper handles both.
test('DATE-SERIALIZE-FIX-2 · A1 · fmtDate signature accepts string | Date | null | undefined at src/lib/format.ts', () => {
  const m = FORMAT.match(/^\s*export\s+function\s+fmtDate\s*\(\s*iso\s*:\s*([^)]+)\)/m);
  assert.ok(m, 'fmtDate must be declared at src/lib/format.ts with iso parameter');
  // Signature must accept BOTH `string` and `Date` (plus null|undefined) so
  // the consumer at OfferCockpitView.tsx:429 stays safe under either shape.
  const sig = m[1].trim();
  assert.ok(/\bstring\b/.test(sig),
    `fmtDate signature MUST accept 'string' (post-unstable_cache shape) — got: ${sig}`);
  assert.ok(/\bDate\b/.test(sig),
    `fmtDate signature MUST accept 'Date' (pre-cache Prisma shape) — got: ${sig}`);
  assert.ok(/\bnull\b/.test(sig),
    `fmtDate signature MUST accept 'null' (matches CommByPeriod.lastReceivedAt: Date | null) — got: ${sig}`);
});

// A2 · Consumer at src/components/cockpit/OfferCockpitView.tsx delegates the
// lastReceivedAt display to fmtDate — never calls `.toISOString()` on the
// raw field. Any regression that reintroduces the raw `.toISOString()` call
// on lastReceivedAt at this file is caught here.
test('DATE-SERIALIZE-FIX-2 · A2 · OfferCockpitView uses fmtDate for lastReceivedAt (no raw .toISOString on Date-typed loaded field)', () => {
  // Positive: the fmtDate call on lastReceivedAt exists in the module.
  assert.ok(
    /fmtDate\s*\(\s*c\.lastReceivedAt\s*\)/.test(CONSUMER),
    'src/components/cockpit/OfferCockpitView.tsx MUST call fmtDate(c.lastReceivedAt) — the defensive coerce closes the unstable_cache/use-client trap',
  );
  // Negative: no author has reintroduced the raw .toISOString() form on the
  // same field. `.toISOString()` may still appear on server-side Date values
  // elsewhere in the file (none today, but if added later this guard remains
  // specific to lastReceivedAt).
  assert.ok(
    !/c\.lastReceivedAt\.toISOString\s*\(/.test(CONSUMER),
    'src/components/cockpit/OfferCockpitView.tsx MUST NOT call c.lastReceivedAt.toISOString() directly — go through fmtDate() (foot-gun after unstable_cache serialises Date → ISO string)',
  );
  // Import discipline: fmtDate is imported from the nhà chung helper module
  // per ARCH §5, not re-implemented inline (bản-2 prevention).
  assert.ok(
    /import\s*\{[^}]*\bfmtDate\b[^}]*\}\s*from\s*['"]@\/lib\/format['"]/.test(CONSUMER),
    "src/components/cockpit/OfferCockpitView.tsx MUST import { fmtDate } from '@/lib/format' (ARCH §5 nhà chung; feedback_second_copy_always_drifts HARD)",
  );
});
