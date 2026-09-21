// K-CAMPAIGN-ESTIMATOR · block α — Bid Calculator verify vectors (PLAN §2.3).
//
// 🟥 CẤU TRÚC:
//   §0 · SOURCE-TRUTH — đọc src/lib/estimator/bid.mjs thật, assert exports +
//                        KHÔNG có bid.ts sibling (BẪY 8e ARCH §5).
//   §1 · CORE — netComm · clicksPerOrder · ceiling · recommended.
//   §2 · AT CPC — costPerOrder · profitPerOrder · roas · verdict · note.
//   §3 · BUDGET — clicksBought · ordersPerDay · profit/day · /month · suggested.
//   §4 · LADDER — @0.05/0.30/0.50/0.75 (số + verdict) từ affworth live.
//   §5 · SENSITIVITY — 4 ô mốc (+62 · +2 · −182 · −5).
//   §6 · VERDICT TIERS — verdictOf ranh giới 3 / 1.5 / 1.0.
//   §7 · EDGE — clamp âm · chia-0 (conv0/cpc0) KHÔNG sinh NaN.
//
// Import trực tiếp từ bid.mjs — KHÔNG mirror inline ([[feedback_second_copy_always_drifts]]).

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeBid,
  verdictOf,
  LADDER_CPCS_USD,
  SENSI_CPCS_USD,
  SENSI_CONVS,
} from '../src/lib/estimator/bid.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ESTDIR = join(__dirname, '..', 'src', 'lib', 'estimator');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }
function close(actual, expected, msg, eps = 1e-6) {
  assert(Math.abs(actual - expected) <= eps, `${msg} (got ${actual}, want ${expected})`);
}
function eq(actual, expected, msg) {
  assert(actual === expected, `${msg} (got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)})`);
}

console.log('§0 · SOURCE-TRUTH');
{
  const src = readFileSync(join(ESTDIR, 'bid.mjs'), 'utf8');
  assert(/export function computeBid\(/.test(src), 'bid.mjs exports computeBid');
  assert(/export function verdictOf\(/.test(src), 'bid.mjs exports verdictOf');
  assert(existsSync(join(ESTDIR, 'bid.d.mts')), 'bid.d.mts sidecar exists');
  assert(!existsSync(join(ESTDIR, 'bid.ts')), 'NO bid.ts sibling (BẪY 8e)');
  eq(typeof computeBid, 'function', 'computeBid is a function');
  eq(LADDER_CPCS_USD.length, 10, 'LADDER_CPCS_USD has 10 levels');
  eq(SENSI_CONVS.length, 5, 'SENSI_CONVS has 5 rows');
  eq(SENSI_CPCS_USD.length, 5, 'SENSI_CPCS_USD has 5 cols');
}

// Bộ input mặc định USD từ affworth live (PLAN §2.3).
const IN = { aov: 100, commPct: 10, convPct: 8, cancelPct: 10, cpc: 0.3, budget: 24 };
const r = computeBid(IN);

console.log('§1 · CORE');
close(r.netComm, 9, 'netComm = 9');
close(r.clicksPerOrder, 12.5, 'clicksPerOrder = 12.5');
close(r.ceiling, 0.72, 'ceiling = 0.72');
close(r.recommended, 0.36, 'recommended = 0.36');

console.log('§2 · AT CPC 0.30');
close(r.at.costPerOrder, 3.75, 'costPerOrder = 3.75');
close(r.at.profitPerOrder, 5.25, 'profitPerOrder = 5.25');
close(r.at.roas, 2.4, 'roas = 2.4');
eq(r.at.verdict, 'LÃI', 'verdict = LÃI');
eq(r.at.note, 'trong khoảng khuyến nghị', 'note = trong khoảng khuyến nghị (0.30 ≤ 0.36)');

console.log('§3 · BUDGET');
close(r.budget.clicksBought, 80, 'clicksBought = 80');
close(r.budget.ordersPerDay, 6.4, 'ordersPerDay = 6.4');
close(r.budget.profitPerDay, 33.6, 'profitPerDay = 33.6');
close(r.budget.profitPerMonth, 1008, 'profitPerMonth = 1008');
close(r.budget.suggestedBudget, 9, 'suggestedBudget = 9');

console.log('§4 · LADDER');
const byCpc = Object.fromEntries(r.ladder.map((row) => [row.cpc, row]));
close(byCpc[0.05].costPerOrder, 0.625, 'ladder@0.05 cost = 0.625');
close(byCpc[0.05].profitPerOrder, 8.375, 'ladder@0.05 profit = 8.375');
close(byCpc[0.05].roas, 14.4, 'ladder@0.05 roas = 14.4');
eq(byCpc[0.05].verdict, 'LÃI LỚN', 'ladder@0.05 verdict = LÃI LỚN');
close(byCpc[0.3].profitPerOrder, 5.25, 'ladder@0.30 profit = 5.25');
eq(byCpc[0.3].verdict, 'LÃI', 'ladder@0.30 verdict = LÃI');
close(byCpc[0.5].costPerOrder, 6.25, 'ladder@0.50 cost = 6.25');
close(byCpc[0.5].profitPerOrder, 2.75, 'ladder@0.50 profit = 2.75');
close(byCpc[0.5].roas, 1.44, 'ladder@0.50 roas = 1.44');
eq(byCpc[0.5].verdict, 'GẦN HÒA', 'ladder@0.50 verdict = GẦN HÒA');
close(byCpc[0.75].profitPerOrder, -0.375, 'ladder@0.75 profit = −0.375');
close(byCpc[0.75].roas, 0.96, 'ladder@0.75 roas = 0.96');
eq(byCpc[0.75].verdict, 'LỖ', 'ladder@0.75 verdict = LỖ');

console.log('§5 · SENSITIVITY');
const ci = (conv) => SENSI_CONVS.indexOf(conv);
const cj = (cpc) => SENSI_CPCS_USD.indexOf(cpc);
close(r.sensitivity[ci(8)][cj(0.1)], 62, 'sensitivity[conv8][cpc0.10] = +62');
close(r.sensitivity[ci(3)][cj(0.25)], 2, 'sensitivity[conv3][cpc0.25] = +2');
close(r.sensitivity[ci(2)][cj(2.0)], -182, 'sensitivity[conv2][cpc2.00] = −182');
close(r.sensitivity[ci(5)][cj(0.5)], -5, 'sensitivity[conv5][cpc0.50] = −5');

console.log('§6 · VERDICT TIERS');
eq(verdictOf(3), 'LÃI LỚN', 'roas 3.0 → LÃI LỚN');
eq(verdictOf(2.4), 'LÃI', 'roas 2.4 → LÃI');
eq(verdictOf(1.5), 'LÃI', 'roas 1.5 (biên) → LÃI');
eq(verdictOf(1.44), 'GẦN HÒA', 'roas 1.44 → GẦN HÒA');
eq(verdictOf(1), 'GẦN HÒA', 'roas 1.0 (biên) → GẦN HÒA');
eq(verdictOf(0.96), 'LỖ', 'roas 0.96 → LỖ');

console.log('§7 · EDGE (clamp + chia-0 KHÔNG NaN)');
{
  const neg = computeBid({ aov: -50, commPct: -10, convPct: -8, cancelPct: -10, cpc: -0.3, budget: -24 });
  assert(Number.isFinite(neg.netComm), 'clamp âm: netComm hữu hạn');
  assert(!Number.isNaN(neg.budget.profitPerMonth), 'clamp âm: profitPerMonth KHÔNG NaN');

  const conv0 = computeBid({ ...IN, convPct: 0 });
  assert(conv0.ceiling === 0, 'conv=0 → ceiling 0');
  assert(Number.isFinite(conv0.budget.profitPerDay) && !Number.isNaN(conv0.budget.profitPerDay), 'conv=0 → profitPerDay hữu hạn (KHÔNG NaN)');
  assert(Number.isFinite(conv0.budget.suggestedBudget), 'conv=0 → suggestedBudget hữu hạn');
  eq(conv0.at.verdict, 'LỖ', 'conv=0 → verdict LỖ');

  const cpc0 = computeBid({ ...IN, cpc: 0 });
  assert(cpc0.at.roas === Infinity, 'cpc=0 → roas ∞ (free clicks)');
  assert(cpc0.budget.clicksBought === 0, 'cpc=0 → clicksBought 0 (guard chia-0)');
  assert(!Number.isNaN(cpc0.budget.profitPerMonth), 'cpc=0 → profitPerMonth KHÔNG NaN');
}

console.log('');
console.log(`  ${pass} pass / ${fail} fail`);
process.exit(fail > 0 ? 1 : 0);
