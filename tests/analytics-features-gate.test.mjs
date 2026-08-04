// Analytics Hub · Phase A · features.ts gate lock (R5 · FIX-R5).
// LOCK: 3 new slugs (/analytics-hub, /strategy-matrix, /cid-risk) MUST
// NOT appear in GATED_HREFS. If a future patch adds them there, Analytics
// Hub disappears from every non-system nav — Jason will assume "gone".
//
// This test parses src/lib/features.ts as text (avoids TS runtime), asserts
// the 5-slug gated list is unchanged and the 3 new slugs are absent.

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }

console.log('\n▶ analytics-features-gate lock (R5)');

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const src = readFileSync(resolve(process.cwd(), 'src/lib/features.ts'), 'utf8');

// Slugs that MUST remain gated (Phase A baseline preserved).
const MUST_GATE = [
  '/campaigns/bulk-generator',
  '/ads-scanner',
  '/traffic-analysis',
  '/affiliate-programs',
  '/spy-hub',
];

for (const slug of MUST_GATE) {
  if (src.includes(`'${slug}'`)) ok(`baseline gated slug preserved: ${slug}`);
  else bad(`baseline gated slug missing: ${slug} — Feature-Access console breaks`);
}

// Slugs that MUST NOT be gated (Analytics Hub Phase A additions).
const MUST_NOT_GATE = [
  '/analytics-hub',
  '/strategy-matrix',
  '/cid-risk',
];

for (const slug of MUST_NOT_GATE) {
  if (src.includes(`'${slug}'`)) bad(`R5 violation: ${slug} appears inside features.ts (should be non-gated)`);
  else ok(`R5 preserved: ${slug} absent from GATED_HREFS`);
}

// Also check nav-data.ts has the 3 entries (positive assertion for A.1).
const nav = readFileSync(resolve(process.cwd(), 'src/components/shell/nav-data.ts'), 'utf8');
for (const slug of MUST_NOT_GATE) {
  if (nav.includes(`'${slug}'`)) ok(`nav-data.ts advertises ${slug}`);
  else bad(`nav-data.ts missing ${slug} — Phase A patch incomplete`);
}

// NEW badge assertion — Jason requires badge on all 3 additions (A.1).
{
  const hasNewBadgeForHub = /\{\s*href:\s*'\/analytics-hub',[^}]*badge:\s*'NEW'/.test(nav);
  const hasNewBadgeForMatrix = /\{\s*href:\s*'\/strategy-matrix',[^}]*badge:\s*'NEW'/.test(nav);
  const hasNewBadgeForRisk = /\{\s*href:\s*'\/cid-risk',[^}]*badge:\s*'NEW'/.test(nav);
  hasNewBadgeForHub ? ok('/analytics-hub carries NEW badge') : bad('/analytics-hub missing NEW badge');
  hasNewBadgeForMatrix ? ok('/strategy-matrix carries NEW badge') : bad('/strategy-matrix missing NEW badge');
  hasNewBadgeForRisk ? ok('/cid-risk carries NEW badge') : bad('/cid-risk missing NEW badge');
}

// leaderOnly assertion for /strategy-matrix (per PLAN §5.A.1 · MEMBER hidden).
{
  const hasLeaderOnly = /\{\s*href:\s*'\/strategy-matrix',[^}]*leaderOnly:\s*true/.test(nav);
  hasLeaderOnly ? ok('/strategy-matrix carries leaderOnly gate (MEMBER hidden from nav)')
                : bad('/strategy-matrix missing leaderOnly gate — MEMBER would see it in nav');
}

console.log(`\n→ features-gate.test: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
