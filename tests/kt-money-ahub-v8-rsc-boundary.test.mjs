// K-MONEY-HF-δ-2 · HF-1 regression guard · RSC / 'use client' boundary for the Analytics Hub v8 root.
//
// PROD BUG (Next digest 1060157711): pure money formatters ahubMoney / ahubSignedMoney were homed in
// the 'use client' DeltaBreakdownBars.tsx, so they became CLIENT references. The RSC (server) page
// src/app/(dash)/analytics-hub/page.tsx invokes ahubSignedMoney() to build the S2 verdictSummary
// prop → Next threw "Attempted to call ahubSignedMoney() from the server but ahubSignedMoney is on
// the client" during flight serialization, at REQUEST time. force-dynamic hid it from build (ARCH §5).
//
// The existing client-boundary grep (§NÂNG-LUẬT #17: "client feature ⇒ 'use client'") did NOT catch
// this — the inverse class is "an RSC/server module imports+CALLS a value homed in a 'use client'
// module". This guard covers that class for the v8 root.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const isUseClient = (src) => /^\s*['"]use client['"]/m.test(src.slice(0, 400));
const barrelBlockOf = (src) =>
  src.match(/import\s*\{[\s\S]*?\}\s*from\s*['"]@\/components\/analytics-hub['"]/)?.[0] ?? '';

test('HF-1 · money-format.ts is SERVER-SAFE (no "use client") and is the single home of the money fns', () => {
  const fmt = read('src/lib/analytics-hub/money-format.ts');
  assert.ok(!isUseClient(fmt), 'money-format.ts must NOT be a client module (the RSC page calls its fns)');
  assert.match(fmt, /export function ahubMoney\s*\(/);
  assert.match(fmt, /export function ahubSignedMoney\s*\(/);
});

test('HF-1 · DeltaBreakdownBars ("use client") no longer DEFINES the money fns — it imports them from the pure lib', () => {
  const d = read('src/components/analytics-hub/DeltaBreakdownBars.tsx');
  assert.ok(isUseClient(d), 'DeltaBreakdownBars is a client component (sanity)');
  assert.doesNotMatch(d, /export function ahubMoney/, 'must not re-home ahubMoney in a use-client module');
  assert.doesNotMatch(d, /export function ahubSignedMoney/, 'must not re-home ahubSignedMoney in a use-client module');
  assert.match(d, /from ['"]@\/lib\/analytics-hub\/money-format['"]/, 'imports the money fns from the pure lib');
});

test('HF-1 · barrel re-exports the money fns from the pure lib (not from the use-client DeltaBreakdownBars)', () => {
  const idx = read('src/components/analytics-hub/index.ts');
  assert.match(idx, /export\s*\{[^}]*\bahubSignedMoney\b[^}]*\}\s*from\s*['"]@\/lib\/analytics-hub\/money-format['"]/);
  assert.match(idx, /export\s*\{[^}]*\bahubMoney\b[^}]*\}\s*from\s*['"]@\/lib\/analytics-hub\/money-format['"]/);
  const deltaExport =
    idx.split('\n').find((l) => /export\s*\{/.test(l) && /from\s*['"]\.\/DeltaBreakdownBars['"]/.test(l)) ?? '';
  assert.doesNotMatch(
    deltaExport,
    /\bahubMoney\b|\bahubSignedMoney\b/,
    'barrel must NOT re-export the money fns from the use-client DeltaBreakdownBars (drags a client ref into the RSC path)',
  );
});

test('HF-1 · page.tsx uses NO money fn (S2 SPEC verdictSummary removed · D445 carve-out) · never via barrel', () => {
  // The only RSC caller of a money fn was the removed S2 SPEC line (verdictSummary).
  // page.tsx now imports/calls none — the D451 boundary is protected a fortiori, and the
  // general guard below still forbids any RSC module calling a 'use client'-homed fn.
  const page = read('src/app/(dash)/analytics-hub/page.tsx');
  assert.doesNotMatch(page, /\bahubSignedMoney\b/, 'page.tsx no longer references ahubSignedMoney');
  assert.doesNotMatch(barrelBlockOf(page), /\bahubMoney\b|\bahubSignedMoney\b/, 'page.tsx must not pull money fns via the barrel');
});

test('HF-1 · no RSC/server module in the v8 root imports+CALLS a function homed in a "use client" module', () => {
  // Function-like exports that live in 'use client' analytics-hub modules (calling one from an RSC throws).
  const clientFnHomes = {
    'src/components/analytics-hub/DeltaBreakdownBars.tsx': ['buildDeltaBars'],
    'src/components/analytics-hub/SixColPivot.tsx': ['moneyS6', 'moneyUsd'],
  };
  const clientFns = new Set();
  for (const [p, fns] of Object.entries(clientFnHomes)) {
    assert.ok(isUseClient(read(p)), `${p} expected to be a client module (home-list sanity)`);
    for (const f of fns) clientFns.add(f);
  }
  // Server (RSC) modules in the v8 root render path.
  const rscModules = [
    'src/app/(dash)/analytics-hub/page.tsx',
    'src/components/analytics-hub/AnalyticsHubShell.tsx',
  ];
  for (const p of rscModules) {
    const src = read(p);
    assert.ok(!isUseClient(src), `${p} must be an RSC/server module`);
    for (const fn of clientFns) {
      assert.doesNotMatch(
        src,
        new RegExp('\\b' + fn + '\\s*\\('),
        `${p} (RSC) must NOT call ${fn}() — it is homed in a 'use client' module (Next: cannot call a client fn from the server)`,
      );
    }
  }
});
