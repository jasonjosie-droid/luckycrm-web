// Analytics Hub · Phase A · avg-commission-per-day skeleton sanity.
// Phase B lands the G10 formula body + real assertion values per
// DATA_CONTRACT §5.3 edge cases (0 snap, 1 snap, SciSpace 260-day).

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }

console.log('\n▶ analytics-avg-comm-per-day skeleton sanity');

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const src = readFileSync(
  resolve(process.cwd(), 'src/lib/analytics/avg-commission-per-day.ts'),
  'utf8',
);

if (src.includes('export function computeAvgCommissionPerDay')) ok('exports computeAvgCommissionPerDay');
else bad('missing computeAvgCommissionPerDay export');

if (src.includes('G10') && src.includes('DATA_CONTRACT §5.1')) {
  ok('docstring cites G10 + DATA_CONTRACT §5.1');
} else {
  bad('docstring missing G10 or DATA_CONTRACT §5.1 anchor');
}

// SciSpace example callout must survive to Phase B.
if (src.includes('SciSpace') && src.includes('260')) ok('SciSpace 260-day example anchored');
else bad('SciSpace 260-day example missing from anchor');

// Contract shape sanity: refCode + domain scope kinds.
if (src.includes("kind: 'refCode'") && src.includes("kind: 'domain'")) {
  ok('AvgCommScope covers refCode + domain kinds');
} else {
  bad('AvgCommScope missing refCode or domain kind');
}

// null return for 0 snapshots (edge case 1 per §5.3).
if (src.includes('null when no snapshots') || src.includes('avgUsdPerDay: number | null')) {
  ok('null return contract for zero-snapshot edge case');
} else {
  bad('missing null-return contract');
}

console.log(`\n→ avg-comm-per-day.test: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
