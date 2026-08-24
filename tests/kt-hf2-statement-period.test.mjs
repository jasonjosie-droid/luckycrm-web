// §HF-2 · PHA 1 · V7(A) hành vi helper + V7(B) mảnh (12) guard nguồn writer.
// FIX-1 (25/08): nhận signature mới `monthsFullyCovered(range, now)` (FIX-A),
// counter theo từng vế `missingNet`/`missingPay` (FIX-B), test đúng nhãn +
// thêm (1b)(1c) MTD/YTD thật · (5b)(5c) thiếu một vế (FIX-C).
// D232 · D244 · D227 · D228 · D142 · D203 · D177 · D182.
//
// Import HÀNG THẬT từ src/lib/analytics/statement-period.mjs — CẤM mirror
// inline (LUẬT MẸ · feedback_second_copy_always_drifts). `now` TIÊM VÀO
// từng ca test, cấm phụ thuộc ngày chạy máy (test xanh hôm nay đỏ mùng 1).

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

console.log('\n▶ kt-hf2-statement-period (D232 · D244 · D227 · D228 · D142 · D203)');

// ═════════════════════════════════════════════════════════════════════════
// §A · monthsFullyCovered — assertion 1·1b·1c·2·3·3b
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

// (1) Kỳ trùng biên 1 tháng · tháng 8 TRỌN VẸN (KHÔNG phải MTD — FIX-C)
console.log('\n▪ (1) kỳ trùng biên 1 tháng · tháng 8 TRỌN VẸN');
{
  const from = vnDate(2026, 7, 1);              // 01/08 VN
  const to = endOfDayVN(vnDate(2026, 7, 31));   // 31/08 VN 23:59:59.999
  // `now` bất kỳ giữa tháng 8 — không dùng vế "hôm nay" vì to đã là ngày cuối.
  const now = vnDate(2026, 7, 25);              // 25/08 làm ví dụ
  const r = monthsFullyCovered({ from, to }, now);
  eq(r.aligned, true, 'aligned=true');
  eq(r.months, [{ year: 2026, month: 8 }], 'months = [{2026,8}]');
}

// (1b) MTD THẬT — kỳ đang chạy, to = hôm nay VN giữa tháng
console.log('\n▪ (1b) MTD thật · from=01/08 · to=25/08 (hôm nay) · G1 vế "HOẶC hôm nay"');
{
  const now = vnDate(2026, 7, 25, 14, 30);      // 25/08 14:30 VN
  const from = vnDate(2026, 7, 1);              // 01/08 VN
  const to = now;                                // TO = hôm nay
  const r = monthsFullyCovered({ from, to }, now);
  eq(r.aligned, true, 'aligned=true (to = hôm nay ⇒ hợp lệ, kể cả to != ngày cuối tháng)');
  eq(r.months, [{ year: 2026, month: 8 }], 'months = [{2026,8}] (đúng tháng đang chạy)');
}

// (1c) YTD THẬT — from=01/01 · to=hôm nay giữa tháng 8
console.log('\n▪ (1c) YTD thật · from=01/01 · to=25/08 (hôm nay)');
{
  const now = vnDate(2026, 7, 25, 14, 30);
  const from = vnDate(2026, 0, 1);              // 01/01 VN
  const to = now;                                // TO = hôm nay
  const r = monthsFullyCovered({ from, to }, now);
  eq(r.aligned, true, 'aligned=true');
  eq(
    r.months,
    [
      { year: 2026, month: 1 },
      { year: 2026, month: 2 },
      { year: 2026, month: 3 },
      { year: 2026, month: 4 },
      { year: 2026, month: 5 },
      { year: 2026, month: 6 },
      { year: 2026, month: 7 },
      { year: 2026, month: 8 },
    ],
    'months = [1..8] (đủ số tháng từ tháng 1 tới tháng hiện tại)',
  );
}

// (2) Kỳ trùng biên nhiều tháng — Q3 2026 (Jul-Sep) đã ĐÓNG (to = 30/09 là cuối tháng)
console.log('\n▪ (2) kỳ trùng biên nhiều tháng · Q3 2026 đóng');
{
  const from = vnDate(2026, 6, 1);              // 01/07 VN
  const to = endOfDayVN(vnDate(2026, 8, 30));   // 30/09 VN 23:59:59.999
  const now = vnDate(2026, 9, 15);              // 15/10 — sau Q3
  const r = monthsFullyCovered({ from, to }, now);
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

// (3) Kỳ trôi cắt đôi tháng ⇒ aligned=false — VẾ `from` KHÔNG được nới
console.log('\n▪ (3) kỳ trôi cắt đôi tháng · 15/07 → 31/08 · vế from CẤM nới');
{
  const from = vnDate(2026, 6, 15);             // 15/07 VN (KHÔNG phải day 1)
  const to = endOfDayVN(vnDate(2026, 7, 31));   // 31/08 VN
  const now = vnDate(2026, 8, 15);
  const r = monthsFullyCovered({ from, to }, now);
  eq(r.aligned, false, 'aligned=false (from.day != 1)');
  eq(r.months, [], 'months=[]');
}

// (3b) Kỳ 30D trôi cả hai đầu — vẫn phải false
console.log('\n▪ (3b) kỳ trôi 30D · 27/07 → 25/08 · aligned=false');
{
  const now = vnDate(2026, 7, 25, 14, 30);
  const from = vnDate(2026, 6, 27);             // 27/07 (KHÔNG phải day 1)
  const to = now;                                // 25/08
  const r = monthsFullyCovered({ from, to }, now);
  eq(r.aligned, false, 'aligned=false (from.day != 1 và cắt đôi tháng 7)');
  eq(r.months, [], 'months=[]');
}

// ═════════════════════════════════════════════════════════════════════════
// §B · sumStatementsByKey — assertion 4·5·5b·5c·6·7 · D203 hai vế hai mệnh đề
// ═════════════════════════════════════════════════════════════════════════

// (4) convRateUsd null ở một dòng ⇒ tổng NULL cả hai vế, missingRate=1
console.log('\n▪ (4) convRateUsd null ⇒ tổng null · missingRate=1 · CẤM cộng 0');
{
  const rows = [
    { key: 'domA', cid: '111', netCostNative: 100, paymentsNative:  80, convRateUsd: 0.5 },
    { key: 'domA', cid: '222', netCostNative: 200, paymentsNative: 150, convRateUsd: null },
  ];
  const r = sumStatementsByKey(rows).get('domA');
  isNull(r.netCostUsd, 'netCostUsd = null (missingNet=1 do rate null)');
  isNull(r.totalPayUsd, 'totalPayUsd = null (missingPay=1 do rate null)');
  eq(r.missingRate, 1, 'missingRate = 1');
  eq(r.missingNet, 1, 'missingNet = 1 (rate null ⇒ đánh dấu cả hai vế thiếu)');
  eq(r.missingPay, 1, 'missingPay = 1');
  eq(r.periodCount, 2, 'periodCount = 2');
  eq(r.cidCount, 2, 'cidCount = 2');
}

// (5) Sentinel row (native rỗng cả hai) ⇒ missingPeriods=1 · cả hai tổng null
console.log('\n▪ (5) sentinel row rỗng cả hai vế native ⇒ tổng null · missingPeriods=1');
{
  const rows = [
    { key: 'domA', cid: '111', netCostNative: 100, paymentsNative:  80, convRateUsd: 0.5 },
    { key: 'domA', cid: '222', netCostNative: null, paymentsNative: null, convRateUsd: 0.5 },
  ];
  const r = sumStatementsByKey(rows).get('domA');
  isNull(r.netCostUsd, 'netCostUsd = null');
  isNull(r.totalPayUsd, 'totalPayUsd = null');
  eq(r.missingPeriods, 1, 'missingPeriods = 1 (rỗng cả hai vế)');
  eq(r.missingNet, 1, 'missingNet = 1');
  eq(r.missingPay, 1, 'missingPay = 1');
  eq(r.missingRate, 0, 'missingRate = 0');
  eq(r.cidCount, 2, 'cidCount = 2');
}

// (5b) FIX-B · thiếu CHỈ vế pay ⇒ totalPayUsd null, netCostUsd VẪN CÓ SỐ
console.log('\n▪ (5b) FIX-B · thiếu CHỈ vế pay ⇒ totalPayUsd=null · netCostUsd có số · missingPay=1');
{
  const rows = [
    { key: 'domA', cid: '111', netCostNative: 100, paymentsNative:  80,  convRateUsd: 1 },
    { key: 'domA', cid: '222', netCostNative: 200, paymentsNative: null, convRateUsd: 1 }, // thiếu pay
  ];
  const r = sumStatementsByKey(rows).get('domA');
  near(r.netCostUsd, 300, 1e-9, 'netCostUsd = 300 (100+200 — vế net đầy đủ)');
  isNull(r.totalPayUsd, 'totalPayUsd = null (missingPay=1)');
  eq(r.missingPay, 1, 'missingPay = 1');
  eq(r.missingNet, 0, 'missingNet = 0');
  eq(r.missingRate, 0, 'missingRate = 0');
  eq(r.missingPeriods, 0, 'missingPeriods = 0 (không dòng nào rỗng cả hai)');
}

// (5c) FIX-B · thiếu CHỈ vế net ⇒ netCostUsd null, totalPayUsd VẪN CÓ SỐ
console.log('\n▪ (5c) FIX-B · thiếu CHỈ vế net ⇒ netCostUsd=null · totalPayUsd có số · missingNet=1');
{
  const rows = [
    { key: 'domA', cid: '111', netCostNative:  100, paymentsNative:  80, convRateUsd: 1 },
    { key: 'domA', cid: '222', netCostNative: null, paymentsNative: 150, convRateUsd: 1 }, // thiếu net
  ];
  const r = sumStatementsByKey(rows).get('domA');
  isNull(r.netCostUsd, 'netCostUsd = null (missingNet=1)');
  near(r.totalPayUsd, 230, 1e-9, 'totalPayUsd = 230 (80+150 — vế pay đầy đủ)');
  eq(r.missingNet, 1, 'missingNet = 1');
  eq(r.missingPay, 0, 'missingPay = 0');
  eq(r.missingRate, 0, 'missingRate = 0');
  eq(r.missingPeriods, 0, 'missingPeriods = 0');
}

// (6) D228 · bất đối xứng khoá workspace
console.log('\n▪ (6) gom byDomain (không ws) ↔ byRef (ws?dom?ref) · D228');
{
  const inputs = [
    { wsId: 1, dom: 'arcads.ai', ref: 'don', cid: 'A1', native: 100, pay:  80, rate: 1 },
    { wsId: 2, dom: 'arcads.ai', ref: 'don', cid: 'B1', native: 200, pay: 150, rate: 1 },
  ];
  const byDomain = sumStatementsByKey(inputs.map((i) => ({
    key: i.dom, cid: i.cid, netCostNative: i.native, paymentsNative: i.pay, convRateUsd: i.rate,
  })));
  eq(byDomain.size, 1, 'byDomain size = 1 (gộp xuyên ws)');
  const dRow = byDomain.get('arcads.ai');
  eq(dRow.cidCount, 2, 'byDomain cidCount = 2');
  near(dRow.netCostUsd, 300, 1e-9, 'byDomain netCostUsd = 300');
  near(dRow.totalPayUsd, 230, 1e-9, 'byDomain totalPayUsd = 230');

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
  eq(r.missingNet, 0, 'missingNet = 0');
  eq(r.missingPay, 0, 'missingPay = 0');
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
// §D · Guard tự thân helper — cấm Date.now() / new Date() trong statement-period.mjs
// (FIX-A · helper phải thuần, `now` tiêm vào)
// ═════════════════════════════════════════════════════════════════════════

console.log('\n▪ (self-guard) statement-period.mjs KHÔNG có Date.now() / new Date() trong thân');
{
  const p = resolve(process.cwd(), 'src/lib/analytics/statement-period.mjs');
  const src = readFileSync(p, 'utf8');
  if (/Date\.now\s*\(/.test(src)) bad('CÓ Date.now() trong statement-period.mjs — helper phải thuần');
  else ok('0 Date.now() trong thân');
  if (/new\s+Date\s*\(\s*\)/.test(src)) bad('CÓ new Date() không tham số trong statement-period.mjs');
  else ok('0 new Date() không tham số trong thân');
}

// ═════════════════════════════════════════════════════════════════════════
// §E · Đột biến RAW — D177 · đảo lần lượt phải làm ĐỎ assertion đúng
// ═════════════════════════════════════════════════════════════════════════
//
// ⓑ statement-period.mjs · nhánh `if (r.convRateUsd == null)` xoá HOÀN TOÀN
//   nội dung block (không missingRate++, không missingNet/Pay++, không continue).
//   ⇒ (4) ĐỎ.
//
// ⓒ statement-period.mjs::monthsFullyCovered · bỏ check `f.day !== 1`
//   ⇒ (3) hoặc (3b) ĐỎ.
//
// ⓓ src/lib/dashboard/fetch-data.ts::queryTopProjects — thêm `wsKey` vào
//   khoá byDomain. PHA 2 mới cook.
//
// ⓕ writers/ads-cost.ts — đảo về biểu thức cộng 4 vế
//   ⇒ (12) ĐỎ.
//
// ⓙ FIX-A · statement-period.mjs — trả về đòi `t.day === lastDayOfT` (bỏ
//    vế HOẶC hôm nay):
//      // const isEndOfMonth = t.day === lastDayOfT;
//      // const isToday = ...;
//      if (t.day !== lastDayOfT) return { months: [], aligned: false };
//    ⇒ (1b) và (1c) ĐỎ (MTD/YTD thật rớt aligned=false).
//
// ⓚ FIX-B · statement-period.mjs — đổi điều kiện đếm missing về `&&`
//    (chỉ đếm khi thiếu cả hai vế):
//      // if (r.netCostNative == null) g.missingNet += 1;
//      // if (r.paymentsNative == null) g.missingPay += 1;
//    ⇒ (5b) và (5c) ĐỎ (con số vế thiếu vẫn được cộng, counter = 0).
//
// ⓛ FIX-A neo vế `from` không được nới · statement-period.mjs — bỏ check
//    `if (f.day !== 1) return { months: [], aligned: false };`
//    ⇒ (3) ĐỎ hoặc (3b) ĐỎ (kỳ 30D lại pass aligned=true).
//    (Trùng ⓒ về mặt logic; giữ tên riêng để dấu vết prompt.)
//
// ⓖ bản gốc (V1 sau FIX-1 + V6 nguyên vẹn) ⇒ tất cả assertion trên XANH.

console.log(`\n▶ SUMMARY · pass=${pass} · fail=${fail}`);
if (fail > 0) process.exit(1);
