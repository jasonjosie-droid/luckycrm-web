// SHARED · K-DS-GUARD · render contract for G-R1..G-R5 harness.
//
// SOURCE: DR-21..DR-24 + DR-23 aggregate (K-DS_PLAN §9.1 rows 21..24).
// Extracted from tests/kt-ds-render-viewports.test.mjs at LÔ 0 · 0.a per MASTER Q5-5A ruling.
//
// Consumers:
//   · tests/kt-ds-render-viewports.test.mjs        anchor (default contract check + full-mode dispatcher)
//   · tests/e2e/kt-ds-render-viewports.spec.ts     Playwright spec (assertions per viewport)
//   · DS-4 lô A                                    imports the same tokens (§THỪA-KẾ)
//
// L-02: this file is the SINGLE source for the render contract. Do NOT re-declare
// VIEWPORTS or RENDER_GUARDS elsewhere — import from here.
// Type sidecar: render-contract.d.mts.

export const VIEWPORTS = Object.freeze([
  Object.freeze({ name: '360',  width: 360,  height: 800  }), // smallest phone
  Object.freeze({ name: '390',  width: 390,  height: 844  }), // iPhone 12/13/14 portrait
  Object.freeze({ name: '768',  width: 768,  height: 1024 }), // tablet portrait / small laptop
  Object.freeze({ name: '1024', width: 1024, height: 768  }), // small laptop landscape
  Object.freeze({ name: '1440', width: 1440, height: 900  }), // desktop
  Object.freeze({ name: '1920', width: 1920, height: 1080 }), // large monitor
]);

export const MANDATED_WIDTHS = Object.freeze([360, 390, 768, 1024, 1440, 1920]);

export const RENDER_GUARDS = Object.freeze([
  Object.freeze({ id: 'G-R1', slug: 'g-r1', measures: 'touch target ≥ 44×44 at ≤480px viewports' }),
  Object.freeze({ id: 'G-R2', slug: 'g-r2', measures: 'scrollWidth > viewport at any of the six viewports' }),
  Object.freeze({ id: 'G-R3', slug: 'g-r3', measures: 'every focusable control has a visible focus ring' }),
  Object.freeze({ id: 'G-R4', slug: 'g-r4', measures: 'every button/link has an accessible name' }),
  Object.freeze({ id: 'G-R5', slug: 'g-r5', measures: 'text contrast on real background after cascade' }),
]);
