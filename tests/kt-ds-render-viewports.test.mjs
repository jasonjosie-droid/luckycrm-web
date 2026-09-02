#!/usr/bin/env node
// kt-ds-render-viewports · K-DS-GUARD · G-R1..G-R5 anchor · DR-21..DR-24 aggregate.
//
// After LÔ 0 · 0.a (base sha 282c79d, MASTER B+ ruling + Q86) this file is the ANCHOR:
//   · Default mode (no env):  validate the six-viewport contract and exit 0.
//     Keeps `npm test` green. DRV-02 resolves G-R* to this anchor by
//     `guardToTestFile` in kt-ds-derivation.test.mjs (naming convention).
//   · Full render mode (KT_DS_RENDER=1):
//         enforce DATABASE_URL_TEST safety rail (tests/_lib/test-db-safety.mjs) first,
//         then spawnSync `npx playwright test tests/e2e/kt-ds-render-viewports.spec.ts
//         --project=chromium-desktop` with env passthrough and propagate exit code.
//         Baseline bootstrap of the five kt-ds-render-*.txt files WAITS on Q86 (no
//         Postgres on this host at 02/09 — see INTENT_LOG §9). Until Q86 is decided,
//         invoking full render mode will RIGHTLY refuse with a clear rail message.
//   · Mutations-only mode (KT_DS_MUTATIONS=1, KT_DS_RENDER unset):
//         spawn Playwright with the same command; the Playwright config omits
//         `webServer` in this mode (page.setContent() is server-free). Used to run the
//         Ⓜ RED→GREEN predicates on any host without a DB.
//
// SOURCE: K-DS_EXECUTOR §DS-3 · LÔ 0 · MASTER Q5-5A ruling (hybrid a′) + B+ ruling.
// L-02: render contract (VIEWPORTS · MANDATED_WIDTHS · RENDER_GUARDS) lives in
//       tests/_lib/render-contract.mjs. This file re-exports for legacy consumers.
// D329: the KHUNG exemption `khung-assertions-deferred-per-P1-fallback` is retired in
//       this same commit — the deferral condition no longer holds (assertions run in
//       the spec when KT_DS_RENDER=1 or KT_DS_MUTATIONS=1).

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { assertExemptions } from './_lib/exemptions.mjs';
import { VIEWPORTS, RENDER_GUARDS, MANDATED_WIDTHS } from './_lib/render-contract.mjs';
import { assertSafeTestDatabaseUrl } from './_lib/test-db-safety.mjs';

// Re-export for compat (any consumer that used to import from the anchor).
export { VIEWPORTS, RENDER_GUARDS };

const TAG = '[kt-ds-render-viewports · G-R1..G-R5 · DR-23]';

// --- Contract validation (runs in BOTH modes; failure short-circuits) ---
const failures = [];
const declared = VIEWPORTS.map((v) => v.width).slice().sort((a, b) => a - b);
const mandated = MANDATED_WIDTHS.slice().sort((a, b) => a - b);
for (const w of mandated) {
  if (!declared.includes(w)) failures.push(`missing viewport ${w} (DR-23 mandates all six)`);
}
if (declared.length !== mandated.length) {
  failures.push(`viewport count ${declared.length} != mandated ${mandated.length}`);
}
for (const g of RENDER_GUARDS) {
  for (const field of ['id', 'slug', 'measures']) {
    if (!g[field] || typeof g[field] !== 'string') {
      failures.push(`render-guard ${g.id || '?'} missing field ${field}`);
    }
  }
}

// --- EXEMPTIONS (D329) · empty after LÔ 0 · 0.a retirement ---
export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS self-check: ${err.message}`);
  process.exit(1);
}

if (failures.length > 0) {
  console.error(`\n${TAG} FAIL · ${failures.length} contract violation(s):`);
  for (const f of failures) console.error(`  · ${f}`);
  process.exit(1);
}

console.log(`${TAG} contract PASS · ${VIEWPORTS.length} viewports (${mandated.join('·')}) · ${RENDER_GUARDS.length} render-guards`);

// --- Mode selection ---
const RENDER_ON = process.env.KT_DS_RENDER === '1';
const MUTATIONS_ON = process.env.KT_DS_MUTATIONS === '1';

// --- Default (offline) mode: contract check only, exit 0 ---
if (!RENDER_ON && !MUTATIONS_ON) {
  console.log(`${TAG} default mode · assertions are gated (set KT_DS_RENDER=1 or KT_DS_MUTATIONS=1 to run the Playwright spec)`);
  process.exit(0);
}

// --- Full render mode: enforce DATABASE_URL_TEST safety rail before touching the DB ---
if (RENDER_ON) {
  assertSafeTestDatabaseUrl(process.env, TAG);
  console.log(`${TAG} full render mode · DATABASE_URL_TEST rail PASS`);
}
if (MUTATIONS_ON && !RENDER_ON) {
  console.log(`${TAG} mutations-only mode · webServer skipped by playwright.config.ts (no DB needed)`);
}

// --- Spawn Playwright and propagate exit code ---
const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');
const SPEC_REL = 'tests/e2e/kt-ds-render-viewports.spec.ts';

console.log(`${TAG} invoking ${SPEC_REL} on --project=chromium-desktop`);
// On Windows, spawning a `.cmd` shim without `shell: true` returns EINVAL — the
// `.cmd` is a shell script, not a native executable. On POSIX we call `npx` directly.
const isWin = process.platform === 'win32';
const cmd = isWin ? 'npx.cmd' : 'npx';
const result = spawnSync(
  cmd,
  ['playwright', 'test', SPEC_REL, '--project=chromium-desktop'],
  {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    env: process.env,
    shell: isWin,
  },
);
if (result.error) {
  console.error(`${TAG} FAIL · could not spawn Playwright: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
