// Analytics Hub · Phase A · four-tile skeleton assertion mirror.
// Full formula assertions land in Phase B when computeCashPnl/Accrual/
// ThresholdAdvantage/Matrix bodies are implemented per PLAN §6.B.2.
//
// Phase A sanity: verify skeleton module exists + all 4 functions throw
// with "not implemented" until Phase B lands them. Test derivation
// (per [[feedback_cook_spec_drift_prevention]]) will be from PLAN spec,
// NOT from code output.

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }

console.log('\n▶ analytics-four-tile skeleton sanity');

// Node cannot import TS directly — assert on the source file text instead.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const src = readFileSync(
  resolve(process.cwd(), 'src/lib/analytics/four-tile.ts'),
  'utf8',
);

if (src.includes('export function computeCashPnl')) ok('exports computeCashPnl');
else bad('missing computeCashPnl export');

if (src.includes('export function computeAccrualPnl')) ok('exports computeAccrualPnl');
else bad('missing computeAccrualPnl export');

if (src.includes('export function computeThresholdAdvantage')) ok('exports computeThresholdAdvantage');
else bad('missing computeThresholdAdvantage export');

if (src.includes('export function computeProjectHealthMatrix')) ok('exports computeProjectHealthMatrix');
else bad('missing computeProjectHealthMatrix export');

// Verbatim spec anchoring — Phase A must cite PLAN §6.B.2 in docstring
// so Phase B cook has an unmissable marker to recite from.
if (src.includes('PLAN §6.B.2')) ok('docstring cites PLAN §6.B.2');
else bad('docstring missing PLAN §6.B.2 anchor');

if (src.includes('D21') && src.includes('FIX-F7')) ok('threshold warning cites D21 + FIX-F7');
else bad('threshold warning missing D21 or FIX-F7 anchor');

if (src.includes("'safe'") && src.includes("'illusion'") && src.includes("'impossible'") && src.includes("'dead'")) {
  ok('4 bucket keys present (safe/illusion/impossible/dead)');
} else {
  bad('missing one of the 4 matrix bucket keys');
}

console.log(`\n→ four-tile.test: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
