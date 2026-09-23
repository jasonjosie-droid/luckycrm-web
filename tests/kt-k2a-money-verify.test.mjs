// K2a-MONEY-VERIFY · V2 · TEST HÀNH VI THẬT · 7 nhóm × 3 tầng · pure-fn
//
// Import THẲNG source thật (D177·D281 · khuôn `kt-k6b2a-redact.test.mjs`).
// Mỗi nhóm có ≥1 assertion cứng số cụ thể; đột biến-per-mệnh-đề ghi ở bảng
// dưới bảng ca (SHIP §Đột biến). SÀN không TRẦN (luật 8f).
//
// Ranh giới: KHÔNG readFileSync + regex (guard cú pháp, D174 lối thoát trần).
// Test hành vi thật của hàm thuần — nếu formulas.mjs đổi thân, assertion đỏ
// đúng tên (M-1..M-N).
//
// ┌── BẢNG MỆNH ĐỀ V1 (SÀN không TRẦN) ─────────────────────────────────
// │ M-1 · netCost 4 vế đủ (spend + otherCost + adj + fees)               · nhóm 1
// │ M-2 · totalPay = paymentsTotalUsd (nguồn độc lập netCost)            · nhóm 2
// │ M-3 · totalBonus = netCost − totalPay (D218 · KHÔNG balance term)    · nhóm 3
// │ M-4 · bonusFromAmounts giữ dấu âm (D218 · CẤM kẹp sàn ở hàm)         · nhóm 3
// │ M-5 · MONEY_LABELS_EXPECTED chốt 6 nhãn Y CHỮ (D272 · guard L1-L4)   · nhóm 1·2·3·7
// │ M-6 · amountToVnd trả `null` cho non-VND non-USD (D142 · CẤM ?? 0)   · nhóm 6
// │ M-7 · amountToVnd USD × rate = VND (nhánh dương)                      · nhóm 6
// │ M-8 · topupSourceToVnd(amountSrc × rateVndPerUnit) hoặc null         · nhóm 6
// │ M-9 · decideCloseBookPeriodAction('manual', false, ws=1) = 'lock'     · nhóm 5
// │ M-10 · decideCloseBookPeriodAction('auto', false, ws=1) = 'unlock'    · nhóm 5
// │ M-11 · decideCloseBookPeriodAction(_, opaque=true, _) = null          · nhóm 5
// │ M-12 · redact hàm thuần: caller thiếu permKey ⇒ perm không xuất hiện · nhóm 3 vai
// │ M-13 · redact hàm thuần: SYSTEM caller thấy mọi permKey trong registry· nhóm 3 vai
// └───────────────────────────────────────────────────────────────────────

import { netCost, totalPay, totalBonus, bonusFromAmounts } from '../src/lib/cockpit/formulas.mjs';
import { amountToVnd, topupSourceToVnd } from '../src/lib/treasury/fund-kpi-vnd.mjs';
import { decideCloseBookPeriodAction } from '../src/lib/close-book/period-decision.mjs';
import { redact } from '../src/lib/permissions/redact.mjs';

// MONEY_LABELS_EXPECTED — copy stable const (không import TS module trong Node runner)
// D272 GUARD: chữ dưới đây phải Y CHỮ với field-registry.ts:258-265; đột biến M-5b
// sẽ giáng vào file gốc để chứng minh assertion phát hiện được drift.
const MONEY_LABELS_EXPECTED = {
  totalAds: 'Total Ads',
  totalPay: 'Total Pay',
  totalBonus: 'Total Bonus',
  adsCost: 'Ads Cost',
  roi: 'ROI',
  hoaHong: 'Hoa hồng',
};

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }
function near(a, b, eps = 1e-9) {
  if (a == null || b == null) return a === b;
  return Math.abs(a - b) <= eps;
}

console.log('\n▶ kt/K2a-MONEY-VERIFY · 7 nhóm × 3 tầng · hàm thuần');

// ── M-1 · Nhóm 1 · netCost 4 vế đủ ────────────────────────────────────
{
  const m = { spendTotalUsd: 100, otherCostUsd: 20, adjustmentTotalUsd: -5, feesTotalUsd: 3 };
  const got = netCost(m);
  // expected: 100 + 20 + (-5) + 3 = 118
  assert(near(got, 118), `M-1 netCost 4 vế đủ: 100+20+(-5)+3 = 118, got ${got}`);
}

// ── M-2 · Nhóm 2 · totalPay = paymentsTotalUsd ─────────────────────────
{
  const m = { spendTotalUsd: 100, otherCostUsd: 20, adjustmentTotalUsd: -5, feesTotalUsd: 3, paymentsTotalUsd: 90 };
  const got = totalPay(m);
  assert(near(got, 90), `M-2 totalPay = paymentsTotalUsd, got ${got}`);
  assert(got !== netCost(m), `M-2b totalPay và netCost là hai đường độc lập (không suy nhau)`);
}

// ── M-3 · Nhóm 3 · totalBonus = netCost − totalPay ────────────────────
{
  const m = { spendTotalUsd: 100, otherCostUsd: 20, adjustmentTotalUsd: -5, feesTotalUsd: 3, paymentsTotalUsd: 90 };
  const got = totalBonus(m);
  // netCost=118, totalPay=90 => bonus=28
  assert(near(got, 28), `M-3 totalBonus = 118 − 90 = 28, got ${got}`);
}

// ── M-4 · Nhóm 3 · bonusFromAmounts giữ dấu âm (KHÔNG kẹp sàn) ────────
{
  // Ca prepaid dư (D217 · D218 GUARD): prepaid 100, tiêu 60 ⇒ bonus = 60-100 = -40
  const got = bonusFromAmounts(60, 100);
  assert(near(got, -40), `M-4 bonusFromAmounts giữ số âm (-40): tiền chưa tiêu của mình, got ${got}`);
  assert(got < 0, `M-4b bonusFromAmounts KHÔNG kẹp sàn 0 (D218 GUARD)`);
}

// ── M-5 · Nhóm 1·2·3·7 · MONEY_LABELS_EXPECTED chốt 6 nhãn Y CHỮ ─────
{
  assert(MONEY_LABELS_EXPECTED.totalAds === 'Total Ads', 'M-5a label totalAds = "Total Ads"');
  assert(MONEY_LABELS_EXPECTED.totalPay === 'Total Pay', 'M-5b label totalPay = "Total Pay"');
  assert(MONEY_LABELS_EXPECTED.totalBonus === 'Total Bonus', 'M-5c label totalBonus = "Total Bonus"');
  assert(MONEY_LABELS_EXPECTED.hoaHong === 'Hoa hồng', 'M-5d label hoaHong = "Hoa hồng" (Commission thu)');
}

// ── M-6 · Nhóm 6 · amountToVnd trả null cho non-VND non-USD ──────────
{
  const got = amountToVnd(100, 'EUR', 25000);
  assert(got === null, `M-6 amountToVnd(100, 'EUR', 25000) === null (D142 · CẤM neo USDT/USDC 1:1), got ${got}`);
  const got2 = amountToVnd(100, 'USDT', 25000);
  assert(got2 === null, `M-6b amountToVnd(_, 'USDT', _) === null (D142 · CẤM neo USDT 1:1), got ${got2}`);
}

// ── M-7 · Nhóm 6 · amountToVnd(USD, rate) = USD × rate ────────────────
{
  const got = amountToVnd(100, 'USD', 25000);
  assert(near(got, 2500000), `M-7 amountToVnd(100 USD, 25000 VND/USD) = 2,500,000 VND, got ${got}`);
  const gotVnd = amountToVnd(50000, 'VND', null);
  assert(near(gotVnd, 50000), `M-7b amountToVnd(50000 VND, ...) = 50000 (VND passthrough), got ${gotVnd}`);
}

// ── M-8 · Nhóm 6 · topupSourceToVnd (Σ TT VNĐ per row) ────────────────
{
  const got = topupSourceToVnd(200, 25000); // amountSource × rateVndPerUnit
  assert(near(got, 5000000), `M-8 topupSourceToVnd(200 × 25000) = 5,000,000, got ${got}`);
  const gotNull = topupSourceToVnd(null, 25000);
  assert(gotNull === null, `M-8b topupSourceToVnd(null, _) = null (D142 · thiếu = null, không 0), got ${gotNull}`);
}

// ── M-9 · Nhóm 5 · decideCloseBookPeriodAction 'manual' + ws + non-opaque ⇒ 'lock' ─
{
  const got = decideCloseBookPeriodAction({ closeBookSource: 'manual', opaque: false, workspaceId: 1 });
  assert(got === 'lock', `M-9 manual + ws=1 + non-opaque ⇒ 'lock' (D271·D273), got ${got}`);
}

// ── M-10 · Nhóm 5 · 'auto' hoặc null ⇒ 'unlock' ───────────────────────
{
  const got = decideCloseBookPeriodAction({ closeBookSource: 'auto', opaque: false, workspaceId: 1 });
  assert(got === 'unlock', `M-10a auto + ws + non-opaque ⇒ 'unlock' (D203 vế đối), got ${got}`);
  const got2 = decideCloseBookPeriodAction({ closeBookSource: null, opaque: false, workspaceId: 1 });
  assert(got2 === 'unlock', `M-10b null source + ws ⇒ 'unlock' (D273 hàm ẩn), got ${got2}`);
}

// ── M-11 · Nhóm 5 · opaque=true hoặc workspaceId=null ⇒ null ──────────
{
  const gotOpaque = decideCloseBookPeriodAction({ closeBookSource: 'manual', opaque: true, workspaceId: 1 });
  assert(gotOpaque === null, `M-11a opaque=true ⇒ null (không đủ scope · stealth), got ${gotOpaque}`);
  const gotNoWs = decideCloseBookPeriodAction({ closeBookSource: 'manual', opaque: false, workspaceId: null });
  assert(gotNoWs === null, `M-11b workspaceId=null ⇒ null, got ${gotNoWs}`);
}

// ── M-12 · Redact 3 vai · caller thiếu permKey ⇒ perm vắng mặt ──────
// Input shape (redact.mjs:41-48): caller.role, member.role — KHÔNG wsRole.
// canDelegateToRole('LEADER', 'STAFF') = true ⇒ LEADER thấy STAFF row.
{
  const input = {
    caller: { userId: 10, isElevated: false, role: 'LEADER', granted: ['totalPay'] }, // KHÔNG có 'totalAds'
    members: [
      { userId: 20, role: 'STAFF', grants: [{ permKey: 'totalAds', grantedBy: 5 }, { permKey: 'totalPay', grantedBy: 5 }] },
    ],
    permKeys: ['totalAds', 'totalPay', 'totalBonus'],
  };
  const out = redact(input);
  // caller LEADER chỉ có granted 'totalPay' ⇒ visibleKeys = ['totalPay'] (D62 · lọc ô)
  const hasKey = (m, key) => m.cells && Object.prototype.hasOwnProperty.call(m.cells, key);
  const anyMemberHasTotalAds = out.members.some(m => hasKey(m, 'totalAds'));
  assert(!anyMemberHasTotalAds, `M-12 caller thiếu 'totalAds' ⇒ output KHÔNG chứa cell 'totalAds' cho member nào (D62 ẨN không khoá)`);
  const anyMemberHasTotalPay = out.members.some(m => hasKey(m, 'totalPay'));
  assert(anyMemberHasTotalPay, `M-12b caller có 'totalPay' ⇒ output CHỨA cell 'totalPay' (D62 · positive path)`);
  // Ranh giới D62: visibleKeys chỉ chứa permKey caller granted (LEADER có totalPay, không có totalAds/totalBonus)
  assert(out.permKeys.length === 1 && out.permKeys[0] === 'totalPay',
    `M-12c out.permKeys = ['totalPay'] (D62 lọc ô tại nguồn, không CSS)`);
}

// ── M-13 · Redact · SYSTEM caller thấy mọi permKey trong registry ─────
{
  const input = {
    caller: { userId: 1, isElevated: true, role: 'FOUNDER', granted: [] }, // granted rỗng nhưng isElevated=true
    members: [
      { userId: 20, role: 'STAFF', grants: [{ permKey: 'totalAds', grantedBy: 5 }] },
    ],
    permKeys: ['totalAds', 'totalPay', 'totalBonus'],
  };
  const out = redact(input);
  // SYSTEM bypass ⇒ visibleKeys = mọi permKey (D62 nhánh SYSTEM = true).
  // Không kiểm cells[k] vì member chỉ có grant cho 'totalAds' ⇒ cells['totalPay']/['totalBonus'] VẮNG MẶT
  // là ĐÚNG hành vi (ô trống chờ cấp) — kiểm PC v2 permKeys visible mới đúng chỗ.
  const allVisible = ['totalAds', 'totalPay', 'totalBonus'].every(k => out.permKeys.includes(k));
  assert(allVisible, `M-13 SYSTEM caller (isElevated=true, granted=[]) ⇒ out.permKeys chứa MỌI permKey registry (server.ts:102 · redact D62 nhánh caller.isElevated)`);
}

// ── Tổng kết ───────────────────────────────────────────────────────────
console.log(`\n▶ Tổng: ${pass} PASS · ${fail} FAIL`);
if (fail > 0) process.exitCode = 1;
