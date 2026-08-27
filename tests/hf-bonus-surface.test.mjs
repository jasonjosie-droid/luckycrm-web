// HF-BONUS-SURFACE · SOURCE-TRUTH GUARD (2026-08-24)
//
// D214 · D215 · D218 · D221 — Total Bonus renders netCost − Total Pay ở cockpit,
// Budget Ring đã xoá hoàn toàn, không cộng đôi refund. Đọc SOURCE thật bằng
// readFileSync (feedback_test_guard_reads_source — LUẬT MẸ [[second-copy-always-drifts]]).
//
// 5 vế bất biến · mỗi vế nghiệm thu bằng ĐỘT BIẾN RAW ĐỎ:
//
//   (ĐẠI LƯỢNG) Không file src/ nào có nhãn /Total Bonus/ trong bán kính ±3 dòng
//               của `unpaidUsd | optimizedBudgetUsd | budgetEffPct` (D214).
//   (CÔNG THỨC) formulas.mjs có `totalBonus` = `netCost(...) − totalPay(...)`;
//               thân KHÔNG chứa `balance` | `unpaid` (D218).
//   (NHÃN)      Chuỗi `Total Bonus` còn nguyên ở 2 điểm cockpit — D214 GUARD
//               cấm đổi nhãn.
//   (XOÁ SẠCH)  grep BudgetRingW9 | budget-ring | optBudgetUsd | budgetEffPct
//               toàn src/ = 0 (trừ atlas.generated.json — regen).
//   (KHÔNG CỘNG ĐÔI) Không chỗ nào trừ `paymentsRefunded` khỏi `paymentsTotal`
//               (D221 · root[17] đã net).
//
// Nghiệm thu ĐỎ + XANH: 7 đột biến ⓐ-ⓖ. ⓖ là "bản gốc → XANH" chống xanh rỗng.

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC  = join(ROOT, 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

// Bỏ block/line comment (giữ chỉ code thật) — guard neo hành vi runtime, không neo docstring.
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

/** Walk src/ recursively, exclude atlas generated & node_modules. */
function walkSrc(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (entry === 'node_modules' || entry === '.next' || entry === '.turbo') continue;
      walkSrc(full, out);
    } else if (
      /\.(ts|tsx|mjs|mts|d\.mts|js|jsx)$/.test(entry) &&
      entry !== 'atlas.generated.json'
    ) {
      out.push(full);
    }
  }
  return out;
}

const ALL_SRC_FILES = walkSrc(SRC);

// ═════════════════════════════════════════════════════════════════════════
// Vế 1 · ĐẠI LƯỢNG — nhãn "Total Bonus" KHÔNG bind vào field NỢ
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (1) ĐẠI LƯỢNG · nhãn Total Bonus KHÔNG kề unpaidUsd/optimizedBudgetUsd/budgetEffPct (±3 dòng)');
{
  const FORBIDDEN = /\bunpaidUsd\b|\boptimizedBudgetUsd\b|\bbudgetEffPct\b|\bbudgetEfficiencyPct\b|\boptBudgetUsd\b/;
  const LABEL     = /Total\s+Bonus/;
  let bindings = 0;
  const hits = [];
  for (const f of ALL_SRC_FILES) {
    const raw = readFileSync(f, 'utf8');
    const src = stripComments(raw);
    const lines = src.split('\n');
    for (let i = 0; i < lines.length; i++) {
      if (!LABEL.test(lines[i])) continue;
      const lo = Math.max(0, i - 3);
      const hi = Math.min(lines.length, i + 4);
      for (let j = lo; j < hi; j++) {
        if (FORBIDDEN.test(lines[j])) {
          bindings++;
          hits.push(`${relative(ROOT, f)}:${i + 1}-${j + 1}`);
          break;
        }
      }
    }
  }
  assert(
    bindings === 0,
    `(1-ĐẠI-LƯỢNG) 0 chỗ nhãn "Total Bonus" kề field NỢ trong ±3 dòng — thực đo ${bindings}${hits.length ? ' · ' + hits.slice(0, 3).join(' · ') : ''}`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Vế 2 · CÔNG THỨC — totalBonus = netCost − totalPay, không balance/unpaid
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (2) CÔNG THỨC · formulas.mjs totalBonus dùng netCost + totalPay, KHÔNG balance/unpaid');
{
  const F = join(SRC, 'lib', 'cockpit', 'formulas.mjs');
  const raw = readFileSync(F, 'utf8');
  const src = stripComments(raw);

  // Thân hàm bonusFromAmounts + totalBonus (rút gọn regex).
  const bonusFromAmountsBody = /export\s+function\s+bonusFromAmounts\s*\([^)]*\)\s*\{([\s\S]*?)\n\}/.exec(src);
  const totalBonusBody       = /export\s+function\s+totalBonus\s*\([^)]*\)\s*\{([\s\S]*?)\n\}/.exec(src);
  assert(bonusFromAmountsBody != null, `(2-BODY-A) formulas.mjs khai export function bonusFromAmounts`);
  assert(totalBonusBody       != null, `(2-BODY-B) formulas.mjs khai export function totalBonus`);

  if (totalBonusBody) {
    const body = totalBonusBody[1];
    assert(
      /netCost\s*\(/.test(body),
      `(2-CÔNG-THỨC-A) totalBonus body gọi netCost(...)`,
    );
    assert(
      /totalPay\s*\(/.test(body) || /bonusFromAmounts\s*\(/.test(body),
      `(2-CÔNG-THỨC-B) totalBonus body gọi totalPay(...) hoặc chuyển qua bonusFromAmounts(...)`,
    );
    // `\b` chỉ ở đầu, không đuôi — bắt identifier `balanceAmountUsd`, `unpaidUsd`.
    assert(
      !/\bbalance/i.test(body) && !/\bunpaid/i.test(body),
      `(2-CÔNG-THỨC-C) totalBonus body KHÔNG chứa 'balance*' | 'unpaid*' (D218)`,
    );
  }

  if (bonusFromAmountsBody) {
    const body = bonusFromAmountsBody[1];
    assert(
      /\breturn\s+netCostUsd\s*-\s*totalPayUsd\s*;?/.test(body) || /-\s*totalPayUsd/.test(body),
      `(2-CÔNG-THỨC-D) bonusFromAmounts body = netCostUsd − totalPayUsd`,
    );
    assert(
      !/\bbalance/i.test(body) && !/\bunpaid/i.test(body),
      `(2-CÔNG-THỨC-E) bonusFromAmounts body KHÔNG chứa balance*/unpaid*`,
    );
  }
}

// ═════════════════════════════════════════════════════════════════════════
// Vế 3 · NHÃN — chuỗi "Total Bonus" CÒN NGUYÊN ở 2 điểm cockpit (D214 GUARD)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (3) NHÃN · chuỗi "Total Bonus" còn nguyên ở 2 điểm cockpit');
{
  const F = join(SRC, 'components', 'cockpit', 'OfferCockpitView.tsx');
  const raw = readFileSync(F, 'utf8');
  const src = stripComments(raw);

  // 2 điểm cockpit render nhãn "Total Bonus":
  //   1. sub tile ở KpiTile W03 (header)
  //   2. cột bảng ref (header:<th>Total Bonus</th>)
  // §LABEL-REGISTRY (khối ④ · D272) đã DỜI literal "Total Bonus" vào bảng
  // src/lib/field-registry.ts — bề mặt render qua `{MONEY_LABELS.totalBonus.label}`.
  // Chuỗi hiển thị KHÔNG đổi ký tự. Guard đếm CẢ HAI dạng (literal + reference).
  const literalHits = (src.match(/Total\s+Bonus/g) ?? []).length;
  const refHits     = (src.match(/MONEY_LABELS\.totalBonus\.label/g) ?? []).length;
  const hits = literalHits + refHits;
  assert(
    hits >= 2,
    `(3-NHÃN) OfferCockpitView.tsx còn ≥2 điểm nhãn "Total Bonus" (literal + MONEY_LABELS.totalBonus.label) — thực đo ${hits} (literal=${literalHits} · ref=${refHits})`,
  );

  // Bind vào totalBonusUsd, KHÔNG bind vào unpaidUsd (theo 2 điểm cụ thể).
  assert(
    /header\.totalBonusUsd\b/.test(src),
    `(3-BIND-A) sub tile bind header.totalBonusUsd (không unpaidUsd)`,
  );
  assert(
    /r\.totalBonusUsd\b/.test(src),
    `(3-BIND-B) cột bảng ref bind r.totalBonusUsd (không r.unpaidUsd)`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Vế 4 · XOÁ SẠCH — grep 0 (loại atlas)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (4) XOÁ SẠCH · grep BudgetRingW9/budget-ring/optBudgetUsd/budgetEffPct src/ = 0 (loại atlas)');
{
  // Regex TỪNG token cấm (không dùng alternation dài dễ trượt token dấu gạch).
  const FORBIDDEN_TOKENS = [
    /\bBudgetRingW9\b/,
    /budget-ring/,
    /\boptBudgetUsd\b/,
    /\bbudgetEffPct\b/,
    /\boptimizedBudgetUsd\b/,
    /\bbudgetEfficiencyPct\b/,
  ];
  const hits = [];
  for (const f of ALL_SRC_FILES) {
    // Loại atlas generated (regen ngoài scope test).
    if (/pandora[\\/]atlas(-|\.)/.test(f)) continue;
    const raw = readFileSync(f, 'utf8');
    const src = stripComments(raw); // D215 GUARD chỉ áp cho CODE, không cấm nhắc trong comment.
    for (const re of FORBIDDEN_TOKENS) {
      if (re.test(src)) {
        hits.push(`${relative(ROOT, f)} · ${re}`);
        break;
      }
    }
  }
  assert(
    hits.length === 0,
    `(4-XOÁ) 0 file src/ còn token cấm — thực đo ${hits.length}${hits.length ? '\n    ' + hits.slice(0, 5).join('\n    ') : ''}`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Vế 5 · KHÔNG CỘNG ĐÔI — 0 chỗ trừ paymentsRefunded khỏi paymentsTotal
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (5) KHÔNG CỘNG ĐÔI · 0 chỗ trừ paymentsRefunded khỏi paymentsTotal (D221)');
{
  // Regex bắt hai form:
  //   `paymentsTotalUsd - paymentsRefundedUsd`
  //   `m.paymentsTotalUsd - (m.paymentsRefundedUsd || 0)`
  //   `x.paymentsTotal - y.paymentsRefundedUsd`
  // Nới prefix giữa `-` và `paymentsRefunded` (cho phép object dereference / cast).
  const DOUBLE_SUB = /\bpaymentsTotal\w*\b\s*-\s*(?:[a-zA-Z_.$()|\s0]{0,30}\b)?paymentsRefunded\w*\b/;
  const hits = [];
  for (const f of ALL_SRC_FILES) {
    if (/pandora[\\/]atlas(-|\.)/.test(f)) continue;
    const raw = readFileSync(f, 'utf8');
    const src = stripComments(raw);
    if (DOUBLE_SUB.test(src)) hits.push(relative(ROOT, f));
  }
  assert(
    hits.length === 0,
    `(5-NO-DOUBLE) 0 chỗ trừ paymentsRefunded khỏi paymentsTotal — thực đo ${hits.length}${hits.length ? ' · ' + hits.slice(0, 3).join(' · ') : ''}`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Vế 6 · SIDECAR KHỚP THÂN — .d.mts declares totalBonus với full MoneyInputs
// (chống landmine D210 sidecar hẹp hơn thân)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (6) SIDECAR KHỚP THÂN · formulas.d.mts totalBonus signature = full MoneyInputs (D210 landmine)');
{
  const F = join(SRC, 'lib', 'cockpit', 'formulas.d.mts');
  const src = readFileSync(F, 'utf8');
  // Tìm declaration `totalBonus: (m: MoneyInputs) => number` HOẶC
  // `export const totalBonus: (m: MoneyInputs) => number`.
  const decl = /export\s+const\s+totalBonus\s*:\s*\(m\s*:\s*MoneyInputs\s*\)\s*=>\s*number/.test(src);
  assert(decl, `(6-SIDECAR) totalBonus signature = (m: MoneyInputs) => number (không Pick hẹp)`);

  const declFromAmounts = /export\s+const\s+bonusFromAmounts\s*:\s*\(\s*netCostUsd\s*:\s*number\s*,\s*totalPayUsd\s*:\s*number\s*\)\s*=>\s*number/.test(src);
  assert(declFromAmounts, `(6-SIDECAR-B) bonusFromAmounts signature = (netCostUsd, totalPayUsd) => number`);
}

// ═════════════════════════════════════════════════════════════════════════
// Meta · file gate
// ═════════════════════════════════════════════════════════════════════════
{
  const F = join(SRC, 'app', '(dash)', 'dashboard', 'widgets', 'BudgetRingW9.tsx');
  assert(!existsSync(F), `(META) BudgetRingW9.tsx đã xoá — thực đo tồn tại: ${existsSync(F)}`);
  const D = join(SRC, 'app', '(dash)', 'analytics-hub', 'budget-ring');
  assert(!existsSync(D), `(META) analytics-hub/budget-ring/ đã xoá — thực đo tồn tại: ${existsSync(D)}`);
}

console.log(`\n${fail === 0 ? '✅' : '❌'} hf-bonus-surface · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
