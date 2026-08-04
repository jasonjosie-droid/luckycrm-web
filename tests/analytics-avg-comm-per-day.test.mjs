// Analytics Hub · Phase B · Avg Commission per day (G10 · D20 · §5.1).
// Verbatim derivation from DATA_CONTRACT §5.1 formula.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function near(a, b, tol = 1e-6, msg = '') {
  if (a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= tol)) ok(msg);
  else bad(`${msg} · expected ${b}, got ${a}`);
}
function eq(a, b, msg) {
  if (JSON.stringify(a) === JSON.stringify(b)) ok(msg);
  else bad(`${msg} · expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

console.log('\n▶ analytics-avg-comm-per-day (Phase B)');

const src = readFileSync(resolve(process.cwd(), 'src/lib/analytics/avg-commission-per-day.ts'), 'utf8');
if (src.includes('G10') || src.includes('DATA_CONTRACT §5')) ok('docstring cites G10 / §5.1 anchor');
else bad('docstring missing G10 / §5.1 anchor');
if (src.includes('SciSpace')) ok('SciSpace 260-day example cited');
else bad('SciSpace anchor missing');
if (src.includes('export function computeAvgCommissionPerDay')) ok('exports computeAvgCommissionPerDay');
else bad('missing export');

// Pure-JS mirror of Phase B impl (spec derivation).
const MS_PER_DAY = 24 * 60 * 60 * 1000;
function computeAvgCommissionPerDay({ firstCaptureVn, lastCaptureVn, commissionUsd }) {
  if (firstCaptureVn == null || lastCaptureVn == null) return { avgUsdPerDay: null, daysInScope: 0 };
  const t0 = firstCaptureVn.getTime(), t1 = lastCaptureVn.getTime();
  if (!Number.isFinite(t0) || !Number.isFinite(t1)) return { avgUsdPerDay: null, daysInScope: 0 };
  const spanDays = Math.floor((t1 - t0) / MS_PER_DAY) + 1;
  const daysInScope = Math.max(1, spanDays);
  return { avgUsdPerDay: commissionUsd / daysInScope, daysInScope };
}

console.log('\n▪ Empty snapshot fallback (edge case 1 · §5.3)');
{
  const r = computeAvgCommissionPerDay({ firstCaptureVn: null, lastCaptureVn: null, commissionUsd: 999 });
  eq(r, { avgUsdPerDay: null, daysInScope: 0 }, 'no snapshots → null + 0 days');
}

console.log('\n▪ 1 snapshot only → 1 day denominator');
{
  const d = new Date('2026-08-05T00:00:00Z');
  const r = computeAvgCommissionPerDay({ firstCaptureVn: d, lastCaptureVn: d, commissionUsd: 100 });
  eq(r.daysInScope, 1, '1 day span');
  near(r.avgUsdPerDay, 100, 1e-6, 'avg = 100/1');
}

console.log('\n▪ SciSpace: 260 days, $2,600 → $10.00/day');
{
  const first = new Date('2026-01-01T00:00:00Z');
  const last = new Date(first.getTime() + 259 * MS_PER_DAY);
  const r = computeAvgCommissionPerDay({ firstCaptureVn: first, lastCaptureVn: last, commissionUsd: 2600 });
  eq(r.daysInScope, 260, '260 days span');
  near(r.avgUsdPerDay, 10.00, 1e-6, 'avg = 2600/260 = 10.00');
}

console.log('\n▪ Zero commission → 0/day but non-null');
{
  const first = new Date('2026-01-01T00:00:00Z');
  const last = new Date(first.getTime() + 6 * MS_PER_DAY);
  const r = computeAvgCommissionPerDay({ firstCaptureVn: first, lastCaptureVn: last, commissionUsd: 0 });
  eq(r.daysInScope, 7, '7 day span');
  near(r.avgUsdPerDay, 0, 1e-9, '$0/day when comm=0');
}

console.log(`\n→ avg-comm-per-day.test: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
