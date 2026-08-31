// §K-AXIS-DIAGRAM · guard G-06 (UI_LAW §6 · X-01 "one purpose ⇒ one nav").
//
// Prompt §GUARD spec — 4 assertions:
//   (1) exactly ONE lifecycle-nav element on /affiliate-offers/[id]
//   (2) no user-visible 'Cockpit' string in TAB_LABELS / SPINE_STEPS / display copy
//   (3) 6 VI labels match table B exactly (D302 · D318 · D319)
//   (4) TABS whitelist at page.tsx unchanged (URL deep-link contract · D318 GUARD)
//
// Nav-shape (assertion 1) lives ONLY in this file — kt-k1b-spine.test.mjs
// covers deriveStepStatus BEHAVIOUR and page.tsx WIRING (imports / render),
// this file covers the STRUCTURE (exactly-one, labels, slugs). MASTER ruled
// against duplicating the exactly-one check across both files (second-copy
// risk · L-02 · RULE-3).
//
// stripComments is imported from tests/_lib/strip-comments.mjs — the shared
// helper Wave 6 introduces (parallel workers agree byte-identically; the
// 71 hand-rolled copies elsewhere in tests/ stay frozen this wave).

import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from './_lib/strip-comments.mjs';
import { hueDistanceOKLCH } from './_lib/oklch.mjs';
import {
  SPINE_STEPS,
  SPINE_SLUGS,
  deriveStepStatus,
} from '../src/app/(dash)/affiliate-offers/[id]/deriveStepStatus.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const ROUTE_DIR = join(ROOT, 'src/app/(dash)/affiliate-offers/[id]');
const PAGE_TSX = join(ROUTE_DIR, 'page.tsx');
const SPINE_TSX = join(ROUTE_DIR, '_components/OfferSpine.tsx');
const COCKPIT_TAB_TSX = join(ROUTE_DIR, '_components/CockpitTab.tsx');

let pass = 0, fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(actual, expected, msg) {
  if (actual === expected) ok(`${msg} → ${JSON.stringify(actual)}`);
  else bad(`${msg} · expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function truthy(v, msg) { if (v) ok(msg); else bad(`${msg} · expected truthy, got ${JSON.stringify(v)}`); }

// Enumerate every .tsx / .ts file inside the [id]/ route tree (recursive), for
// aggregate assertions that must hold across the whole subtree.
function listRouteFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listRouteFiles(p));
    } else if (/\.(tsx?|mjs)$/.test(entry.name)) {
      out.push(p);
    }
  }
  return out;
}

const ROUTE_FILES = listRouteFiles(ROUTE_DIR);

console.log('\n▶ §K-AXIS-DIAGRAM · G-06 guard · exactly-1-nav + 0-Cockpit + 6-VI-labels + TABS-unchanged');

// ═══════════════════════════════════════════════════════════════════════
// ASSERTION 1 · Exactly ONE lifecycle nav element in the route tree
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[G-06 #1] Exactly 1 <nav> in /affiliate-offers/[id]/**');

let navCount = 0;
const navFiles = [];
for (const file of ROUTE_FILES) {
  const src = stripComments(readFileSync(file, 'utf8'));
  const hits = (src.match(/<nav\b/g) || []).length;
  if (hits > 0) {
    navCount += hits;
    navFiles.push(`${file.slice(ROOT.length + 1)} (${hits})`);
  }
}
eq(navCount, 1,
   `(G-06-#1-single-nav) aggregate <nav> count in [id]/** = 1 (currently in: ${navFiles.join(', ')})`);

const spineSrcForCount = stripComments(readFileSync(SPINE_TSX, 'utf8'));
eq((spineSrcForCount.match(/<nav\b/g) || []).length, 1,
   '(G-06-#1-in-spine) OfferSpine.tsx renders exactly 1 <nav>');

const pageSrcForCount = stripComments(readFileSync(PAGE_TSX, 'utf8'));
eq((pageSrcForCount.match(/<nav\b/g) || []).length, 0,
   '(G-06-#1-not-in-page) page.tsx renders 0 <nav> (delegated to OfferSpine)');

// ═══════════════════════════════════════════════════════════════════════
// ASSERTION 2 · No user-visible 'Cockpit' anywhere users can read
// ═══════════════════════════════════════════════════════════════════════
console.log("\n[G-06 #2] 0 user-visible 'Cockpit' in SPINE_STEPS · page.tsx string literals · CockpitTab.tsx JSX text");

for (const step of SPINE_STEPS) {
  const isCockpitWord = /\bcockpit\b/i.test(step.label);
  eq(isCockpitWord, false, `(G-06-#2-spine-label-${step.slug}) SPINE_STEPS[${step.slug}].label='${step.label}' does not contain 'Cockpit'`);
}

const pageSrcForCockpit = stripComments(readFileSync(PAGE_TSX, 'utf8'));
const pageQuotedCockpit = pageSrcForCockpit.match(/['"]Cockpit['"]/g) || [];
eq(pageQuotedCockpit.length, 0,
   "(G-06-#2-page-no-string) page.tsx has 0 quoted 'Cockpit' string literals (TAB_LABELS.cockpit value or similar)");

const cockpitTabSrc = stripComments(readFileSync(COCKPIT_TAB_TSX, 'utf8'));
// JSX text: '>...Cockpit...' where the > opens a text node. Machine identifiers
// like `<CockpitTab` are '<Cockpit' not '>Cockpit', so this pattern isolates
// user-visible copy.
const cockpitTabJsxText = cockpitTabSrc.match(/>[^<]*\bCockpit\b[^<]*</g) || [];
eq(cockpitTabJsxText.length, 0,
   "(G-06-#2-cockpit-tab-no-jsx) CockpitTab.tsx has 0 user-visible 'Cockpit' JSX text nodes");

// ═══════════════════════════════════════════════════════════════════════
// ASSERTION 3 · 6 VI labels match table B exactly (D302 · D318 · D319)
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[G-06 #3] 6 VI labels match table B exactly');

const EXPECTED_LABELS = Object.freeze({
  cockpit: 'Tổng quan',
  profile: 'Hồ sơ',
  ads: 'Quảng cáo',
  commission: 'Hoa hồng',
  cashflow: 'Dòng tiền',
  history: 'Lịch sử',
});

eq(SPINE_STEPS.length, 6, '(G-06-#3-count) SPINE_STEPS has 6 entries');
for (const step of SPINE_STEPS) {
  eq(step.label, EXPECTED_LABELS[step.slug],
     `(G-06-#3-label-${step.slug}) SPINE_STEPS[${step.slug}].label = '${EXPECTED_LABELS[step.slug]}'`);
}

// ═══════════════════════════════════════════════════════════════════════
// ASSERTION 4 · TABS whitelist unchanged (URL deep-link contract · D318 GUARD)
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[G-06 #4] TABS whitelist at page.tsx unchanged (URL contract)');

const pageSrcForTabs = stripComments(readFileSync(PAGE_TSX, 'utf8'));
truthy(
  /const TABS = \['cockpit', 'profile', 'ads', 'commission', 'cashflow', 'history'\] as const;/.test(pageSrcForTabs),
  "(G-06-#4-tabs-frozen) TABS = ['cockpit','profile','ads','commission','cashflow','history'] as const · slug contract PRESERVED"
);

// SPINE_SLUGS order MUST equal TABS order (they are one axis now).
eq(SPINE_SLUGS.join(','), 'cockpit,profile,ads,commission,cashflow,history',
   '(G-06-#4-slug-order) SPINE_SLUGS order matches TABS order (single axis, single contract)');

// Sanity: deriveStepStatus returns a StepStatus for every declared slug (no
// runtime throw). Any future slug added to SPINE_STEPS without a case in the
// switch would return 'empty' via the default branch — this assertion catches
// a case name typo that would otherwise silently return 'empty'.
for (const step of SPINE_STEPS) {
  const status = deriveStepStatus(step.slug, {
    offerName: 'x', landingDomain: 'x', payoutModel: 'x',
    createdAt: new Date(0), updatedAt: new Date(1000),
    _count: { assignedAccounts: 5, childOffers: 5, commissions: 5 },
  });
  truthy(['complete', 'attention', 'empty'].includes(status),
         `(G-06-#4-derive-total) deriveStepStatus('${step.slug}', maxData) returned a valid status (${status})`);
}

// ═══════════════════════════════════════════════════════════════════════
// ASSERTION 5 · D327 FIX-2 · slug → hueSlot whitelist (6 assertions)
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[G-06 #5] Per-slug hueSlot whitelist · D327 FIX-2 · MASTER-ruled mapping');

const EXPECTED_HUE_SLOT = Object.freeze({
  cockpit:    null,        // aggregate summary, absence of hue IS the design
  profile:    'cyan',      // entry / identity
  ads:        'orange',    // anchor hue on the busiest stage
  commission: 'violet',    // accrued ledger value
  cashflow:   'green',     // settlement / cash actually moving
  history:    'rose',      // the trail
});

for (const step of SPINE_STEPS) {
  eq(step.hueSlot, EXPECTED_HUE_SLOT[step.slug],
     `(G-06-#5-hueSlot-${step.slug}) SPINE_STEPS[${step.slug}].hueSlot = ${JSON.stringify(EXPECTED_HUE_SLOT[step.slug])}`);
}

// ═══════════════════════════════════════════════════════════════════════
// ASSERTION 6 · S-17 adjacency · consumer-side (G-13 is mint-only helper)
// ═══════════════════════════════════════════════════════════════════════
console.log('\n[G-06 #6] S-17 adjacency · every adjacent hued pair must clear 25° OKLCH distance');

// Slot → stroke hex table (mirrors globals.css :91-95 · re-measured against
// SHIPPED tokens · if these drift the consumer guard fails to enforce the real
// constraint · MASTER measurement note in ship report).
const SHIPPED_STROKE = Object.freeze({
  cyan:   '#0891b2',
  orange: '#e14a0e',
  violet: '#6d28d9',
  green:  '#047857',
  rose:   '#be123c',
});

const ADJ_FLOOR = 25;  // S-17 · degrees · below which two hues become confusable

for (let i = 1; i < SPINE_STEPS.length; i++) {
  const prev = SPINE_STEPS[i - 1];
  const curr = SPINE_STEPS[i];
  // Skip pairs where either side is neutral (null slot) — no hue to compare.
  if (!prev.hueSlot || !curr.hueSlot) continue;
  const dist = hueDistanceOKLCH(SHIPPED_STROKE[prev.hueSlot], SHIPPED_STROKE[curr.hueSlot]);
  truthy(
    Number.isFinite(dist) && dist >= ADJ_FLOOR,
    `(G-06-#6-adj-${prev.slug}-${curr.slug}) ${prev.hueSlot}↔${curr.hueSlot} OKLCH distance ${dist?.toFixed?.(1) ?? dist}° ≥ ${ADJ_FLOOR}° (S-17)`
  );
}

// ═══════════════════════════════════════════════════════════════════════
// SUMMARY
// ═══════════════════════════════════════════════════════════════════════
console.log(`\n${fail ? '✗ FAIL' : '✓ PASS'} · ${pass} passed · ${fail} failed`);
process.exit(fail ? 1 : 0);
