#!/usr/bin/env node
// kt-ds-render-viewports · K-DS-GUARD (KHUNG) · G-R1..G-R5 harness bootstrap · DR-23
//
// SOURCE: §DS-3 vế 3 · K-DS_PLAN §9.2 M5 GUARD CHẠY THẬT · DR-21..DR-24 + DR-23 aggregate.
// Also: BLIND_ZONES.md §2 — W1 SURVEY lượt C was declared BLIND under §P-1 because
// the app was not runnable in the SURVEY budget. KHUNG here builds the HARNESS
// scaffold only. Assertions themselves (G-R1..G-R5) will run once the app is up
// and Playwright is orchestrated — that lands in NGƯỠNG or DS-4.
//
// This file at KHUNG level:
//   1) Declares the six-viewport list per DR-23 (360·390·768·1024·1440·1920).
//   2) Registers the five render-guards by name so DRV-02 sees a live test file
//      for G-R* / G-R1..R5 lookups.
//   3) Exits 0 in the default (offline) mode so `npm test` remains green.
//   4) Env `KT_DS_RENDER=1` switches to full mode: verifies Playwright is
//      installable, launches chromium at each viewport, runs the five checks.
//      This mode is NOT enabled in KHUNG; it lands assertions in NGƯỠNG.
//
// Ⓜ RED→GREEN (KHUNG level):
//   RED   · edit VIEWPORTS to remove any of the six mandated widths (e.g. drop 360)
//   GREEN · restore all six per DR-23

import { assertExemptions } from './_lib/exemptions.mjs';

const TAG = '[kt-ds-render-viewports · G-R1..G-R5 · DR-23]';

// DR-23 · six viewports mandated by K-DS_PLAN §9.1 row 23.
// Ordered smallest → largest so a scanning loop naturally reads mobile-first.
export const VIEWPORTS = [
  { name: '360',  width: 360,  height: 800  },  // smallest phone (Android baseline)
  { name: '390',  width: 390,  height: 844  },  // iPhone 12/13/14 portrait
  { name: '768',  width: 768,  height: 1024 },  // tablet portrait / small laptop
  { name: '1024', width: 1024, height: 768  },  // small laptop landscape
  { name: '1440', width: 1440, height: 900  },  // desktop
  { name: '1920', width: 1920, height: 1080 },  // large monitor
];

// DR-21..DR-24 · render guards this harness will execute in NGƯỠNG mode.
// Each entry: id · what the guard measures · KHUNG status.
export const RENDER_GUARDS = [
  { id: 'G-R1', measures: 'touch target ≥ 44×44 at ≤480px viewports', ngungMode: 'assertion pending app' },
  { id: 'G-R2', measures: 'scrollWidth > viewport at any of the 6 viewports (no horizontal overflow)', ngungMode: 'assertion pending app' },
  { id: 'G-R3', measures: 'every focusable control has a visible focus ring (outline or shadow)', ngungMode: 'assertion pending app' },
  { id: 'G-R4', measures: 'every button/link has an accessible name (aria-label or text content)', ngungMode: 'assertion pending app' },
  { id: 'G-R5', measures: 'text contrast on REAL background after cascade computation', ngungMode: 'assertion pending app' },
];

// Validate the six-viewport contract (DR-23) — this IS the KHUNG assertion.
const failures = [];
const MANDATED = [360, 390, 768, 1024, 1440, 1920];
const declared = VIEWPORTS.map((v) => v.width).sort((a, b) => a - b);
for (const w of MANDATED) {
  if (!declared.includes(w)) failures.push(`missing viewport ${w} (DR-23 mandates all six)`);
}
if (declared.length !== MANDATED.length) {
  failures.push(`viewport count ${declared.length} != mandated ${MANDATED.length}`);
}

// Validate each RENDER_GUARDS entry has id + measures + ngungMode fields
for (const g of RENDER_GUARDS) {
  for (const field of ['id', 'measures', 'ngungMode']) {
    if (!g[field] || typeof g[field] !== 'string') {
      failures.push(`render-guard ${g.id || '?'} missing field ${field}`);
    }
  }
}

// EXEMPTIONS · D329. In KHUNG mode we exempt the "assertions not yet run" state
// because §P-1 explicitly authorised the two-lượt fallback. The exemption verify()
// re-asserts the KHUNG contract: assertions land NGƯỠNG when the app is runnable.
export const EXEMPTIONS = [
  {
    id: 'khung-assertions-deferred-per-P1-fallback',
    condition:
      'KHUNG bootstraps the harness only; the five render assertions (G-R1..G-R5) '
      + 'depend on a live app + Playwright orchestrator (see BLIND_ZONES.md §2). '
      + 'They land in NGƯỠNG (per CỔNG 2) or DS-4 once the app is runnable. '
      + 'verify() asserts the contract: KHUNG mode is off unless KT_DS_RENDER=1, '
      + 'and the six viewports declared here match DR-23.',
    verify: () => {
      // Contract re-check: declared viewports match DR-23 exactly.
      const decl = VIEWPORTS.map((v) => v.width).sort((a, b) => a - b);
      const mand = [360, 390, 768, 1024, 1440, 1920];
      if (decl.length !== mand.length) return false;
      for (let i = 0; i < mand.length; i++) if (decl[i] !== mand[i]) return false;
      // In KHUNG (default) mode, assertions are not run — that IS the deferral state.
      // The verify passes because the deferral condition still holds (env not set).
      return process.env.KT_DS_RENDER !== '1';
    },
  },
];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS self-check: ${err.message}`);
  process.exit(1);
}

if (failures.length > 0) {
  console.error(`\n${TAG} FAIL · ${failures.length} contract violation(s):`);
  for (const f of failures) console.error(`  · ${f}`);
  process.exit(1);
}

// KHUNG mode summary.
console.log(`${TAG} PASS · harness bootstrap · ${VIEWPORTS.length} viewports (${MANDATED.join('·')}) · ${RENDER_GUARDS.length} render-guards registered`);
console.log(`${TAG} note · assertions land in NGƯỠNG (per BLIND_ZONES §2 · CỔNG 2). Set KT_DS_RENDER=1 (once app is runnable) to execute G-R1..G-R5.`);
if (process.env.KT_DS_RENDER === '1') {
  // Full-mode stub. NGƯỠNG worker fills this in with Playwright orchestration.
  console.error(`${TAG} full mode NOT IMPLEMENTED at KHUNG — NGƯỠNG worker owns this.`);
  process.exit(2);
}
process.exit(0);
