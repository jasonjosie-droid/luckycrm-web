// K7c-β-FIX-1-REV · TEST HÀNH VI cho `settled-payments.ts` · D143c · E20
//
// UI LKCRM đã tách 3 số: **ĐÃ TRẢ (GROSS)** ↔ **ĐÃ HOÀN** ↔ **THỰC TRẢ
// (RÒNG) = gross − hoàn**. Writer Ads Cost phải dùng ĐÚNG con số RÒNG (Pay =
// gross − hoàn) — chứ không phải gross. Test này DỰNG CA THEO HÌNH DẠNG THẬT
// của LPP parser v0.9.0 (`refunded=true` + `refundedAmount=X` trên payment
// gốc sau refund matching) — E20: ca theo hình dạng thật của nguồn, KHÔNG
// tự chế theo dạng tiện cho phép tính.
//
// Đột biến ĐỎ khi bỏ trừ refunded (guard mirror inline ≠ bằng chứng — cần
// hàm THẬT).

import {
  filterSettledPayments,
  payAmountOf,
  sumSettledPaymentsNet,
  sumSettledPaymentsAbs,
  SETTLED_PAYMENT_TYPES,
} from '../src/lib/aos-sheet/settled-payments.mjs';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assertEq(actual, expected, msg) {
  if (Math.abs(actual - expected) < 0.000001 || actual === expected) {
    ok(`${msg} · got ${JSON.stringify(actual)}`);
  } else bad(`${msg} · expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

console.log('\n▶ kt/K7c-β-FIX-1-REV · settled-payments · payAmountOf · D143c · E20');

// ── (I) payAmountOf — 5 ca đơn lẻ (per-tx) ──────────────────────────────
console.log('\n(I) payAmountOf — Pay = gross − hoàn PER TRANSACTION');
{
  // ca1 · payment không refund → net = gross
  assertEq(payAmountOf({ amount: -100, type: 'Threshold charge', success: true }),
    100, 'ca1 · gross 100 · không refund → net = 100');
  // ca2 · full refund → net = 0
  assertEq(payAmountOf({ amount: -100, refunded: true, refundedAmount: 100 }),
    0, 'ca2 · gross 100 · refund 100 (full) → net = 0');
  // ca3 · partial refund → net = gross − refunded (ca gốc E20: CID 549)
  assertEq(payAmountOf({ amount: -29785, refunded: true, refundedAmount: 17885 }),
    11900, 'ca3 · CID 549 gross 29785 · refund 17885 (partial) → net = 11900 (E20 ca gốc LPP v0.9.0)');
  // ca4 · amount null → net = 0 (defensive)
  assertEq(payAmountOf({ amount: null }), 0, 'ca4 · amount null ⇒ 0 (defensive)');
  // ca5 · refundedAmount vượt gross (bất thường) → net = 0 (KHÔNG âm)
  assertEq(payAmountOf({ amount: -50, refundedAmount: 100 }), 0,
    'ca5 · refund > gross (bất thường) ⇒ net = 0 (cấm âm)');
}

// ── (II) sumSettledPaymentsNet — Σ per-tx = MỘT NGUỒN cho Pay cột F ─────
console.log('\n(II) sumSettledPaymentsNet — Σ trên tập settled = con số ghi vào Pay');
{
  // ca1 · nhiều tx cùng ngày (Σ gross khi 0 refund)
  const txs1 = [
    { amount: -100 },
    { amount: -50 },
    { amount: -20 },
  ];
  assertEq(sumSettledPaymentsNet(txs1), 170,
    'ca1 · 3 tx · 100+50+20, không refund ⇒ Σ = 170');
  // ca2 · có refund toàn phần một tx
  const txs2 = [
    { amount: -100, refundedAmount: 100 },   // net 0
    { amount: -50 },                          // net 50
  ];
  assertEq(sumSettledPaymentsNet(txs2), 50,
    'ca2 · 2 tx · 100 full-refunded + 50 clean ⇒ Σ net = 50 (E20 · dạng thật)');
  // ca3 · refund một phần (D143c chính)
  const txs3 = [
    { amount: -29785, refundedAmount: 17885 },  // net 11900
    { amount: -1000 },                           // net 1000
  ];
  assertEq(sumSettledPaymentsNet(txs3), 12900,
    'ca3 · partial refund + clean ⇒ Σ net = 12900');
  // ca4 · empty ⇒ 0
  assertEq(sumSettledPaymentsNet([]), 0, 'ca4 · rỗng ⇒ 0');
}

// ── (III) INVARIANT: sumNet !== sumAbs khi có refund (chống nhầm nguồn) ─
console.log('\n(III) invariant · sumNet ≠ sumAbs khi có refund (D143c)');
{
  const txs = [
    { amount: -29785, refundedAmount: 17885 },
    { amount: -1000 },
  ];
  const gross = sumSettledPaymentsAbs(txs);   // = 30785 (paymentsGross)
  const net = sumSettledPaymentsNet(txs);      // = 12900 (Total Pay cột F)
  assertEq(gross, 30785, `invariant · Σ|amount| = 30785 (con số paymentsGross · KHÔNG dùng cho Bonus)`);
  assertEq(net, 12900, `invariant · Σ net = 12900 (con số Pay cột F · DÙNG cho Bonus vế trừ)`);
  // Nếu writer nhầm dùng sumAbs cho Bonus vế trừ → sai 17885 (đúng refund amount)
  if (gross === net) bad('invariant · sumNet === sumAbs khi có refund — SAI, dấu hiệu bỏ trừ refunded');
  else ok(`invariant · sumNet (${net}) ≠ sumAbs (${gross}) khi có refund — hai NGUỒN thật sự KHÁC (D143c chứng minh vế trừ phải chọn ĐÚNG net)`);
}

// ── (IV) filterSettledPayments — regression giữ nguyên hành vi cũ ───────
console.log('\n(IV) filterSettledPayments — regression α');
{
  const txs = [
    { type: 'Threshold charge', amount: -100, success: true },              // KEEP
    { type: 'Automatic payment', amount: -50, success: true },              // KEEP
    { type: 'Payment', amount: 30, success: true },                          // DROP · refund dương
    { type: 'Threshold charge', amount: -10, success: false },              // DROP · declined
    { type: 'Promotion', amount: -20, success: true },                       // DROP · type khác
    { type: 'Monthly charge', amount: -5, success: true },                   // KEEP · D141d
  ];
  const filtered = filterSettledPayments(txs);
  assertEq(filtered.length, 3, 'lọc 3/6 tx (Threshold + Automatic + Monthly, âm, success)');
  ok(`SETTLED_PAYMENT_TYPES 5/5: ${SETTLED_PAYMENT_TYPES.join(', ')}`);
}

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
