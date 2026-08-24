// §HF-2 · PHA 1 · V7(A) hành vi helper + V7(B) mảnh (12) guard nguồn writer.
// D232 · D244 · D227 · D228 · D142 · D203 · D177 · D182.
//
// Import HÀNG THẬT từ src/lib/analytics/statement-period.mjs — CẤM mirror
// inline (LUẬT MẸ · feedback_second_copy_always_drifts). Đo tại HEAD hiện
// tại; đột biến RAW ở cuối file phải revert xanh (ⓖ) hoặc đỏ đúng assertion
// dự đoán (D177).

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  monthsFullyCovered,
  sumStatementsByKey,
} from '../src/lib/analytics/statement-period.mjs';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function near(a, b, tol = 1e-9, msg = '') {
  if (typeof a !== 'number' || Number.isNaN(a)) {
    bad(`${msg} · expected ~${b}, got ${JSON.stringify(a)}`);
    return;
  }
  if (Math.abs(a - b) <= tol) ok(msg);
  else bad(`${msg} · expected ${b}, got ${a}`);
}
function eq(a, b, msg) {
  if (JSON.stringify(a) === JSON.stringify(b)) ok(msg);
  else bad(`${msg} · expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}
function isNull(v, msg) {
  if (v === null) ok(msg);
  else bad(`${msg} · expected null, got ${JSON.stringify(v)}`);
}

console.log('\n▶ kt-hf2-statement-period (D232 · D244 · D227 · D228 · D142)');

// ═════════════════════════════════════════════════════════════════════════
// §A · monthsFullyCovered — assertion 1·2·3
// ═════════════════════════════════════════════════════════════════════════

// VN wall-clock (UTC+7) — dựng from/to như `TimeframeRange` sinh ra.
function vnDate(y, m, day, h = 0, min = 0) {
  const VN_OFFSET_MS = 7 * 3600 * 1000;
  return new Date(Date.UTC(y, m, day, h, min) - VN_OFFSET_MS);
}
function endOfDayVN(d) {
  // Khớp `endOfDayVN` của timeframe.ts: startOfDayVN + 24h − 1ms
  const VN_OFFSET_MS = 7 * 3600 * 1000;
  const u = new Date(d.getTime() + VN_OFFSET_MS);
  const startVN = vnDate(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate());
  return new Date(startVN.getTime() + 24 * 3600 * 1000 - 1);
}

// (1) Kỳ trùng biên 1 tháng ⇒ đúng 1 tháng, aligned=true
console.log('\n▪ (1) kỳ trùng biên 1 tháng · MTD tháng 8/2026');
{
  const from = vnDate(2026, 7, 1);              // 01/08 VN
  const to = endOfDayVN(vnDate(2026, 7, 31));   // 31/08 VN 23:59:59.999
  const r = monthsFullyCovered({ from, to });
  eq(r.aligned, true, 'aligned=true');
  eq(r.months, [{ year: 2026, month: 8 }], 'months = [{2026,8}]');
}

// (2) Kỳ trùng biên nhiều tháng ⇒ đủ các tháng — Q3 2026 (Jul-Sep)
console.log('\n▪ (2) kỳ trùng biên nhiều tháng · Q3 2026');
{
  const from = vnDate(2026, 6, 1);              // 01/07 VN
  const to = endOfDayVN(vnDate(2026, 8, 30));   // 30/09 VN 23:59:59.999
  const r = monthsFullyCovered({ from, to });
  eq(r.aligned, true, 'aligned=true');
  eq(
    r.months,
    [
      { year: 2026, month: 7 },
      { year: 2026, month: 8 },
      { year: 2026, month: 9 },
    ],
    'months = [7,8,9]',
  );
}

// (3) Kỳ trôi cắt đôi tháng ⇒ aligned=false, months rỗng
console.log('\n▪ (3) kỳ trôi cắt đôi tháng · 15/07 → 31/08');
{
  const from = vnDate(2026, 6, 15);             // 15/07 VN
  const to = endOfDayVN(vnDate(2026, 7, 31));   // 31/08 VN
  const r = monthsFullyCovered({ from, to });
  eq(r.aligned, false, 'aligned=false');
  eq(r.months, [], 'months=[]');
}

// Bổ sung: kỳ trôi 30D không trùng biên
console.log('\n▪ (3b) kỳ trôi 30D · to = hôm nay giữa tháng · aligned=false');
{
  const from = vnDate(2026, 6, 27);             // 27/07
  const to = endOfDayVN(vnDate(2026, 7, 25));   // 25/08
  const r = monthsFullyCovered({ from, to });
  eq(r.aligned, false, 'aligned=false (30D trôi cắt đôi hai tháng)');
  eq(r.months, [], 'months=[]');
}

// ═════════════════════════════════════════════════════════════════════════
// §B · sumStatementsByKey — assertion 4·5·6·7
// ═════════════════════════════════════════════════════════════════════════

// (4) convRateUsd null ở một dòng ⇒ tổng null, missingRate=1, KHÔNG cộng 0
console.log('\n▪ (4) convRateUsd null ⇒ tổng null · missingRate=1 · CẤM cộng 0');
{
  const rows = [
    { key: 'domA', cid: '111', netCostNative: 100, paymentsNative:  80, convRateUsd: 0.5 },
    { key: 'domA', cid: '222', netCostNative: 200, paymentsNative: 150, convRateUsd: null },
  ];
  const r = sumStatementsByKey(rows).get('domA');
  isNull(r.netCostUsd, 'netCostUsd = null (anyMissing)');
  isNull(r.totalPayUsd, 'totalPayUsd = null (anyMissing)');
  eq(r.missingRate, 1, 'missingRate = 1');
  eq(r.periodCount, 2, 'periodCount = 2 (đếm cả dòng thiếu rate)');
  eq(r.cidCount, 2, 'cidCount = 2');
}

// (5) Thiếu một tháng của một CID — caller đưa sentinel row (native=null
// cả hai vế) để đánh dấu "expected kỳ này nhưng KHÔNG có sao kê". Helper
// đếm vào missingPeriods và trả tổng null.
console.log('\n▪ (5) thiếu một tháng của một CID ⇒ tổng null · missingPeriods=1');
{
  const rows = [
    { key: 'domA', cid: '111', netCostNative: 100, paymentsNative:  80, convRateUsd: 0.5 },
    { key: 'domA', cid: '222', netCostNative: null, paymentsNative: null, convRateUsd: 0.5 }, // sentinel
  ];
  const r = sumStatementsByKey(rows).get('domA');
  isNull(r.netCostUsd, 'netCostUsd = null (missingPeriods > 0)');
  isNull(r.totalPayUsd, 'totalPayUsd = null (missingPeriods > 0)');
  eq(r.missingPeriods, 1, 'missingPeriods = 1');
  eq(r.missingRate, 0, 'missingRate = 0 (rate không phải nguyên nhân)');
  eq(r.cidCount, 2, 'cidCount = 2');
}

// (6) D228 · bất đối xứng khoá workspace
console.log('\n▪ (6) gom byDomain (không ws) ↔ byRef (ws?dom?ref) · D228');
{
  const inputs = [
    // arcads.ai/don ở 2 workspace khác nhau, cùng ref
    { wsId: 1, dom: 'arcads.ai', ref: 'don', cid: 'A1', native: 100, pay:  80, rate: 1 },
    { wsId: 2, dom: 'arcads.ai', ref: 'don', cid: 'B1', native: 200, pay: 150, rate: 1 },
  ];
  const byDomain = sumStatementsByKey(inputs.map((i) => ({
    key: i.dom, cid: i.cid, netCostNative: i.native, paymentsNative: i.pay, convRateUsd: i.rate,
  })));
  eq(byDomain.size, 1, 'byDomain size = 1 (gộp xuyên ws)');
  const dRow = byDomain.get('arcads.ai');
  eq(dRow.cidCount, 2, 'byDomain cidCount = 2');
  near(dRow.netCostUsd, 300, 1e-9, 'byDomain netCostUsd = 300 (100+200)');
  near(dRow.totalPayUsd, 230, 1e-9, 'byDomain totalPayUsd = 230 (80+150)');

  const byRef = sumStatementsByKey(inputs.map((i) => ({
    key: `${i.wsId}?${i.dom}?${i.ref}`, cid: i.cid, netCostNative: i.native, paymentsNative: i.pay, convRateUsd: i.rate,
  })));
  eq(byRef.size, 2, 'byRef size = 2 (tách theo ws)');
  near(byRef.get('1?arcads.ai?don').netCostUsd, 100, 1e-9, 'byRef ws1 = 100');
  near(byRef.get('2?arcads.ai?don').netCostUsd, 200, 1e-9, 'byRef ws2 = 200');
}

// (7) Đủ dữ liệu ⇒ tổng khớp Σ(native × rate) tính tay
console.log('\n▪ (7) đủ dữ liệu · tổng = Σ(native × rate)');
{
  const rows = [
    { key: 'domA', cid: '111', netCostNative: 1000, paymentsNative:  800, convRateUsd: 0.5 },
    { key: 'domA', cid: '111', netCostNative:  500, paymentsNative:  400, convRateUsd: 0.5 },
    { key: 'domA', cid: '222', netCostNative:  200, paymentsNative:  100, convRateUsd: 1.0 },
  ];
  const r = sumStatementsByKey(rows).get('domA');
  // Σ netCost USD = 500 + 250 + 200 = 950 · Σ pay USD = 400 + 200 + 100 = 700
  near(r.netCostUsd, 950, 1e-9, 'netCostUsd = 950');
  near(r.totalPayUsd, 700, 1e-9, 'totalPayUsd = 700');
  eq(r.cidCount, 2, 'cidCount = 2');
  eq(r.periodCount, 3, 'periodCount = 3');
  eq(r.missingRate, 0, 'missingRate = 0');
  eq(r.missingPeriods, 0, 'missingPeriods = 0');
}

// ═════════════════════════════════════════════════════════════════════════
// §C · V6 · guard nguồn cho writers/ads-cost.ts — assertion (12)
// (còn assertion 8·9·10·11·13·14·15 để PHA 2)
// ═════════════════════════════════════════════════════════════════════════

console.log('\n▪ (12) writers/ads-cost.ts DÙNG helper · KHÔNG cộng tại chỗ');
{
  const p = resolve(process.cwd(), 'src/lib/aos-sheet/writers/ads-cost.ts');
  const src = readFileSync(p, 'utf8');
  if (/import\s*\{[^}]*\bcomputeNetCostNative\b[^}]*\}\s*from\s*['"]@\/lib\/billing-snapshot\/dedupe\.mjs['"]/.test(src)) {
    ok('import { computeNetCostNative } from @/lib/billing-snapshot/dedupe.mjs');
  } else {
    bad('THIẾU import computeNetCostNative từ dedupe.mjs');
  }
  // Neo theo BẤT BIẾN HÀNH VI (mảng đúng 4 field + reduce +), không neo theo số dòng.
  const badPattern = /\[\s*p\.spendTotal\s*,\s*p\.otherCost\s*,\s*p\.adjustmentTotal\s*,\s*p\.feesTotal\s*\][\s\S]{0,120}\.reduce\s*\(/;
  if (badPattern.test(src)) {
    bad('CÒN biểu thức cộng 4 vế tại chỗ · vi phạm RULE-3 (bản thứ hai luôn drift)');
  } else {
    ok('KHÔNG còn biểu thức cộng 4 vế tại chỗ · RULE-3 ĐÓNG');
  }
}

// ═════════════════════════════════════════════════════════════════════════
// §D · Đột biến RAW — D177 · đảo lần lượt phải làm ĐỎ assertion đúng
// (dán ở đây để tái tạo được từ file test; ⓖ = giữ nguyên phải XANH)
// ═════════════════════════════════════════════════════════════════════════
//
// ⓑ trong src/lib/analytics/statement-period.mjs · nhánh
//   `if (r.convRateUsd == null)` XOÁ HOÀN TOÀN nội dung block (không
//   `missingRate++`, không `continue`). Rate null chảy xuống nhân với
//   `null` → JS `null * n = 0`, tổng không đếm dòng đó nhưng KHÔNG null.
//   ⇒ (4) ĐỎ: `netCostUsd expected null got 50` + `missingRate=0 !=1`.
//
// ⓒ trong src/lib/analytics/statement-period.mjs::monthsFullyCovered
//   ĐỔI dòng `if (f.day !== 1) return { months: [], aligned: false };`
//   thành `void f;` (bỏ check ngày đầu tháng).
//   ⇒ (3) ĐỎ: aligned=true, months có [7,8] khi kỳ 15/07 → 31/08.
//
// ⓓ trong src/lib/dashboard/fetch-data.ts::queryTopProjects — thêm `wsKey`
//   vào khoá `byDomain`. PHA 2 mới cook (chưa áp trong PHA 1).
//
// ⓕ trong src/lib/aos-sheet/writers/ads-cost.ts — ĐẢO edit V6 · thay
//   lời gọi helper bằng biểu thức cũ:
//     const netCost = [p.spendTotal, p.otherCost, p.adjustmentTotal, p.feesTotal]
//       .map((x) => x != null ? Number(x) : 0)
//       .reduce((a, b) => a + b, 0);
//   ⇒ (12) ĐỎ (regex bắt biểu thức cộng 4 vế).
//
// ⓖ bản gốc (V1 + V6 nguyên vẹn) ⇒ tất cả assertion trên XANH.

console.log(`\n▶ SUMMARY · pass=${pass} · fail=${fail}`);
if (fail > 0) process.exit(1);
