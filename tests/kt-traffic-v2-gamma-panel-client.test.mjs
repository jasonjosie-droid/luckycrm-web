// K-TRAFFIC-V2-γ · panel.client.tsx source-truth guard.
// Verify D275 client-cửa · state machine · fetch flow · TC chips · write-back · 402/429 handling.
// Assertion target ≥ 20 (§5 test table row 5).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'panel.client.tsx'), 'utf8');

test('PC-01 · First-line "use client" directive (D275 client-cửa)', () => {
  assert.match(SRC, /^'use client';/m);
});

test('PC-02 · DomainEnrichmentPanel exported · props interface exported', () => {
  assert.match(SRC, /export function DomainEnrichmentPanel\(/);
  assert.match(SRC, /export interface DomainEnrichmentPanelProps/);
});

test('PC-03 · State machine: idle | fetching | ready | error | writing-back', () => {
  assert.match(SRC, /kind:\s*['"]idle['"]/);
  assert.match(SRC, /kind:\s*['"]fetching['"]/);
  assert.match(SRC, /kind:\s*['"]ready['"]/);
  assert.match(SRC, /kind:\s*['"]error['"]/);
  assert.match(SRC, /kind:\s*['"]writing-back['"]/);
});

test('PC-04 · Fetches /api/enrich/[domain] with providerId param', () => {
  assert.match(SRC, /\/api\/enrich\/\$\{encodeURIComponent\(domain\)\}\?providerId=\$\{initialProviderId\}/);
});

test('PC-05 · Delegates ads-scanner call to callAdsScannerFor (D392 lối B)', () => {
  assert.match(SRC, /callAdsScannerFor\(domain\)/);
});

test('PC-06 · Parallelized enrich + ads-scanner (Promise.all)', () => {
  assert.match(SRC, /Promise\.all\(\[[\s\S]*?fetch\(enrichUrl[\s\S]*?callAdsScannerFor/);
});

test('PC-07 · HTTP 402 → credit exhausted message + /settings/enrichment-providers link', () => {
  assert.match(SRC, /enrichRes\.status\s*===\s*402/);
  assert.match(SRC, /Hết credit/);
  assert.match(SRC, /\/settings\/enrichment-providers/);
});

test('PC-08 · HTTP 429 → retry-after header parse + retry state', () => {
  assert.match(SRC, /enrichRes\.status\s*===\s*429/);
  assert.match(SRC, /retry-after/);
  assert.match(SRC, /retryAfterSec/);
});

test('PC-09 · profile-compact-2-cards → NO auto-fetch on mount (K-TRAFFIC-V2-HF-γ-04 · cost concern)', () => {
  // Post-γ-04: compact mode CẤM auto-fetch. Mount either receives initialEnrichment
  // (state=ready pre-populated from AffiliateOffer stored fields) or stays idle
  // until manual Refetch. Old auto-fetch useEffect gate removed.
  assert.doesNotMatch(SRC, /mode\s*===\s*['"]profile-compact-2-cards['"]\s*&&\s*state\.kind\s*===\s*['"]idle['"]\s*&&\s*hasActiveKey/);
  // fetchAll callback still declared (manual Refetch button wire).
  assert.match(SRC, /const\s+fetchAll\s*=\s*useCallback/);
  assert.match(SRC, /onClick=\{fetchAll\}/);
});

test('PC-10 · traffic-full → manual Fetch button', () => {
  assert.match(SRC, /['"]Fetch['"]/);
});

test('PC-11 · TC1..TC4 computed via tc-helpers', () => {
  assert.match(SRC, /computeTC1\(/);
  assert.match(SRC, /computeTC2\(/);
  assert.match(SRC, /computeTC3\(/);
  assert.match(SRC, /computeTC4\(/);
  assert.match(SRC, /deriveStatus\(/);
});

test('PC-12 · TC1 window passed as 45 to computeTC1 (D390)', () => {
  assert.match(SRC, /computeTC1\(ads\.advertisers,\s*45\)/);
});

test('PC-13 · Write-back POST /api/enrichment/apply-to-offer with applyToNullOnly:true', () => {
  assert.match(SRC, /\/api\/enrichment\/apply-to-offer/);
  assert.match(SRC, /applyToNullOnly:\s*true/);
});

test('PC-14 · Toast message on write-back success ("Đã cập nhật ... trường")', () => {
  assert.match(SRC, /Đã cập nhật \$\{applied\} trường/);
  assert.match(SRC, /Bỏ qua \$\{skipped\} trường/);
});

test('PC-15 · Provider dropdown disabled with only "sitedata-goany" option (D389 sole provider)', () => {
  assert.match(SRC, /<option value="sitedata-goany">sitedata-goany<\/option>/);
  assert.match(SRC, /<select[\s\S]*?disabled/);
});

test('PC-16 · 17-col table render maps columns.map((c) => c.render(row))', () => {
  assert.match(SRC, /columns\.map\(\(c\)\s*=>\s*\(/);
  assert.match(SRC, /c\.render\(activeRow\)/);
});

test('PC-17 · 2-card compact layout has TC chip strip', () => {
  assert.match(SRC, /row\?\.tc1/);
  assert.match(SRC, /row\?\.tc2/);
  assert.match(SRC, /row\?\.tc3/);
  assert.match(SRC, /row\?\.tc4/);
});

test('PC-18 · Link to /traffic-analysis?domains=... only encoded via encodeURIComponent (④ DI DỜI · slug not in logic)', () => {
  assert.match(SRC, /encodeURIComponent\(domain\)/);
});

test('PC-19 · CẤM import "server-only" (D275 client bundle không kéo server dep)', () => {
  // Require at start-of-line (comments won't match): actual TS import declaration.
  assert.doesNotMatch(SRC, /^import\s+['"]server-only['"]/m);
});

test('PC-20 · CẤM import Prisma or db module', () => {
  assert.doesNotMatch(SRC, /from\s*['"]@\/lib\/db['"]/);
  assert.doesNotMatch(SRC, /from\s*['"]@prisma\/client['"]/);
});

test('PC-21 · Register link consumed via getRegisterLink helper (single source · D387)', () => {
  assert.match(SRC, /getRegisterLink\(row\.network,\s*row\.domain\)/);
});

test('PC-22 · fmtNumber consumed for Traffic display', () => {
  assert.match(SRC, /fmtNumber\(monthlyVisits\)/);
});

test('PC-23 · Kính Lúp KHÔNG port (D393) — no magnifier keywords', () => {
  assert.doesNotMatch(SRC, /Kính Lúp/);
  assert.doesNotMatch(SRC, /magnifier/i);
});
