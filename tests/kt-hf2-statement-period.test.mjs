// §HF-2 · PHA 1 · V7(A) hành vi helper + V7(B) mảnh (12) guard nguồn writer.
// FIX-1 (25/08): nhận signature mới `monthsFullyCovered(range, now)` (FIX-A),
// counter theo từng vế `missingNet`/`missingPay` (FIX-B), test đúng nhãn +
// thêm (1b)(1c) MTD/YTD thật · (5b)(5c) thiếu một vế (FIX-C).
// D232 · D244 · D227 · D228 · D142 · D203 · D177 · D182.
//
// Import HÀNG THẬT từ src/lib/analytics/statement-period.mjs — CẤM mirror
// inline (LUẬT MẸ · feedback_second_copy_always_drifts). `now` TIÊM VÀO
// từng ca test, cấm phụ thuộc ngày chạy máy (test xanh hôm nay đỏ mùng 1).

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import {
  monthsFullyCovered,
  sumStatementsByKey,
  isAccountRunningMonth,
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
// §D2 · BỔ SUNG 2(a) · monthsFullyCovered ném TypeError khi range/now dị dạng
// (D242 · phân biệt "kỳ trôi hợp lệ" (im lặng) với "lỗi lập trình" (kêu))
// ═════════════════════════════════════════════════════════════════════════

console.log('\n▪ (defensive) monthsFullyCovered ném TypeError khi tham số dị dạng · KHÔNG ném khi kỳ trôi hợp lệ');
{
  const now = vnDate(2026, 7, 25);
  const validFrom = vnDate(2026, 7, 1);
  const validTo = endOfDayVN(vnDate(2026, 7, 31));

  // Kỳ trôi hợp lệ ⇒ KHÔNG ném, trả aligned=false
  try {
    const r = monthsFullyCovered({ from: vnDate(2026, 6, 15), to: validTo }, now);
    if (r.aligned === false) ok('kỳ trôi hợp lệ ⇒ aligned=false (không ném)');
    else bad('kỳ trôi hợp lệ ⇒ đáng lẽ aligned=false');
  } catch (e) { bad(`kỳ trôi hợp lệ KHÔNG được ném · ném: ${e.message}`); }

  // Dị dạng: range=null ⇒ ném TypeError
  try { monthsFullyCovered(null, now); bad('range=null đáng lẽ NÉM'); }
  catch (e) { if (e instanceof TypeError) ok('range=null ⇒ TypeError'); else bad(`range=null · ném sai: ${e}`); }

  // range.from không phải Date ⇒ ném
  try { monthsFullyCovered({ from: '2026-08-01', to: validTo }, now); bad('from=string đáng lẽ NÉM'); }
  catch (e) { if (e instanceof TypeError) ok('from=string ⇒ TypeError'); else bad(`from=string · ném sai: ${e}`); }

  // now không phải Date ⇒ ném (không được default sang Date.now())
  try { monthsFullyCovered({ from: validFrom, to: validTo }, undefined); bad('now=undefined đáng lẽ NÉM'); }
  catch (e) { if (e instanceof TypeError) ok('now=undefined ⇒ TypeError (cấm default)'); else bad(`now=undefined · ném sai: ${e}`); }
}

// ═════════════════════════════════════════════════════════════════════════
// §E · V7(B) · isAccountRunningMonth (D251 · D253) · assertion 16-19
// ═════════════════════════════════════════════════════════════════════════

console.log('\n▪ V7(B) · D251/D253 · isAccountRunningMonth · 4 tổ hợp lịch × closedAt');

// (16) tháng chưa hết + CID closedAt=null ⇒ running=true
{
  const now = vnDate(2026, 7, 15); // 15/08/2026 VN (tháng 8 chưa hết)
  const acc = { closedAt: null };
  const candidate = { year: 2026, month: 8 };
  const r = isAccountRunningMonth(acc, candidate, now);
  eq(r, true, '(16) tháng chưa hết + closedAt=null ⇒ running=true');
}

// (17) tháng chưa hết + CID closedAt đã set giữa tháng ⇒ running=false
{
  const now = vnDate(2026, 7, 15);
  const acc = { closedAt: vnDate(2026, 7, 10) }; // chốt giữa tháng
  const candidate = { year: 2026, month: 8 };
  const r = isAccountRunningMonth(acc, candidate, now);
  eq(r, false, '(17) tháng chưa hết + closedAt đã set ⇒ running=false');
}

// (18) tháng ĐÃ hết + CID closedAt=null ⇒ running=false
{
  const now = vnDate(2026, 7, 15); // 15/08 · tháng 8 chưa hết
  const acc = { closedAt: null };
  const candidate = { year: 2026, month: 7 }; // tháng 7 đã hết
  const r = isAccountRunningMonth(acc, candidate, now);
  eq(r, false, '(18) tháng ĐÃ hết + closedAt=null ⇒ running=false (candidate != tháng hiện tại)');
}

// (19) Hàng gộp 3 CID, 2 đã chốt 1 chưa ⇒ hàng chạy (còn 1 CID running)
{
  const now = vnDate(2026, 7, 15);
  const candidate = { year: 2026, month: 8 };
  const accounts = [
    { closedAt: vnDate(2026, 7, 5) },   // chốt
    { closedAt: vnDate(2026, 6, 20) },  // chốt
    { closedAt: null },                 // chưa
  ];
  const rowRunning = accounts.some((a) => isAccountRunningMonth(a, candidate, now));
  eq(rowRunning, true, '(19) hàng gộp: 2 chốt + 1 chưa ⇒ hàng CHẠY (còn ít nhất 1 CID running)');
}

// ═════════════════════════════════════════════════════════════════════════
// §F · V7(B) · Guard nguồn — assertion 8-11 + 13-15 + 20 + 21
// ═════════════════════════════════════════════════════════════════════════

const dashFetchPath = resolve(process.cwd(), 'src/lib/dashboard/fetch-data.ts');
const dashFetchSrc = readFileSync(dashFetchPath, 'utf8');
const queryTopProjectsBlock = (dashFetchSrc.match(/async function queryTopProjects[\s\S]+?^}\s*$/m) ?? [''])[0];

// (8) grep adsSpendAccrual trong src/ = 0 (trừ atlas.generated.json + comment)
console.log('\n▪ (8) grep `adsSpendAccrualUsd` trong src/ = 0 (γ khai tử · D207 vế ③ đóng)');
{
  // Walk src/, đếm hit `adsSpendAccrualUsd` KHÔNG trong atlas + KHÔNG trong comment.
  function walk(dir, results = []) {
    
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        if (['node_modules', '.next', 'dist', 'build'].includes(e.name)) continue;
        walk(full, results);
      } else if (/\.(tsx?|jsx?|mjs|mts)$/.test(e.name)) {
        const src = readFileSync(full, 'utf8');
        // Strip line + block comments
        const stripped = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
        if (/\badsSpendAccrualUsd\b/.test(stripped)) {
          results.push(full);
        }
      }
    }
    return results;
  }
  const hits = walk(resolve(process.cwd(), 'src'));
  eq(hits.length, 0, `(8) 0 file source có \`adsSpendAccrualUsd\` (thấy: ${hits.length})`);
}

// (9) grep TỔ HỢP 2 kim (D203 · hai vế một mệnh đề mỗi vế):
//   (9a) nhãn "Ads (accrual kỳ)"      = 0
//   (9b) tooltip "Sẽ khớp sau HF-2"   = 0  ← chặn tooltip quay lại mà không
//                                            cần field adsSpendAccrualUsd
//                                            quay lại cùng.
console.log('\n▪ (9) grep 2 kim nhãn ⚠ + tooltip HF-2 trong src/ = 0 (D203 · một mệnh đề mỗi vế)');
{
  function walkNoComments(dir, needle, results = []) {

    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      if (e.isDirectory()) {
        if (['node_modules', '.next', 'dist', 'build'].includes(e.name)) continue;
        walkNoComments(full, needle, results);
      } else if (/\.(tsx?|jsx?|mjs|mts)$/.test(e.name)) {
        const src = readFileSync(full, 'utf8');
        const stripped = src
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/^\s*\/\/.*$/gm, '')
          .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
        if (stripped.includes(needle)) results.push(full);
      }
    }
    return results;
  }
  const labelHits = walkNoComments(resolve(process.cwd(), 'src'), 'Ads (accrual kỳ)');
  eq(labelHits.length, 0, `(9a) 0 file có nhãn "Ads (accrual kỳ)" (thấy: ${labelHits.length})`);
  const tooltipHits = walkNoComments(resolve(process.cwd(), 'src'), 'Sẽ khớp sau HF-2');
  eq(tooltipHits.length, 0, `(9b) 0 file có tooltip "Sẽ khớp sau HF-2" (thấy: ${tooltipHits.length})`);
}

// (10) queryTopProjects 0 lần đọc BillingSnapshot
console.log('\n▪ (10) queryTopProjects 0 lần đọc BillingSnapshot (D232 · nguồn = statement)');
{
  if (/billingSnapshot/i.test(queryTopProjectsBlock)) {
    bad('(10) queryTopProjects còn đọc BillingSnapshot');
  } else {
    ok('(10) queryTopProjects 0 lần đọc BillingSnapshot');
  }
}

// (11) truy vấn statement có orderBy + take + cảnh báo trần
console.log('\n▪ (11) truy vấn statement có `orderBy` + `take` + cảnh báo chạm trần (D211)');
{
  assert(/accountStatementPeriod\.findMany/.test(queryTopProjectsBlock),
    '(11a) có truy vấn accountStatementPeriod.findMany');
  // §HF-3 (28/08) · hằng dời sang `../query/caps.ts` với tên `CAP_STATEMENT_ROWS`.
  assert(/STATEMENT_ROWS_TAKE|CAP_STATEMENT_ROWS|take:\s*20000/.test(queryTopProjectsBlock),
    '(11b) truy vấn statement có `take` bằng hằng có tên');
  // Neo chặt: orderBy phải là array bắt đầu với { accountId: ... }
  assert(/orderBy:\s*\[\s*\{\s*accountId\s*:/.test(queryTopProjectsBlock),
    '(11c) truy vấn statement có `orderBy: [{ accountId: ... }, ...]`');
  // §HF-3 · vế warn ĐÓNG qua nhà chung `takeWithWarn` (query/take-with-warn.ts).
  // Guard neo cả hai khuôn: inline hoặc dùng helper.
  const HAS_INLINE = /statementRows\.length\s*===\s*STATEMENT_ROWS_TAKE[\s\S]{0,200}console\.warn/.test(queryTopProjectsBlock);
  const HAS_TWW    = /takeWithWarn<[^>]+>\(\s*['"]queryTopProjects\.statementRows['"]/.test(queryTopProjectsBlock);
  assert(HAS_INLINE || HAS_TWW,
    '(11d) có cảnh báo khi statementRows chạm trần — inline hoặc dùng takeWithWarn (D211)');
}
function assert(cond, msg) { if (cond) ok(msg); else bad(msg); }

// (13) 4 điểm mặc định kỳ đổi (không còn '30D' ở 4 điểm hành vi thực)
console.log('\n▪ (13) mặc định kỳ = MTD ở 4 điểm hành vi (D241 · V5)');
{
  const tf = readFileSync(resolve(process.cwd(), 'src/lib/dashboard/timeframe.ts'), 'utf8');
  // HF-2 δ.0.1 (Master 9 Option C · 20/09): layout.tsx is a passthrough; the Phase A shell (h1 + TabBar +
  // TimeframePillShared) moved to _components/PhaseAShell.tsx, which owns the MTD default.
  const layout = readFileSync(resolve(process.cwd(), 'src/app/(dash)/analytics-hub/_components/PhaseAShell.tsx'), 'utf8');
  // Chỉ neo 4 điểm CỤ THỂ — grep repo sẽ dương giả vì '30D' vẫn hợp lệ ở PRESETS_V2.
  // timeframe.ts:268 (resolveTimeframe fallback custom)
  assert(/if\s*\(\s*!norm\.ok\s*\)\s*return\s+resolveTimeframe\(\s*['"]MTD['"]/.test(tf),
    '(13a) timeframe.ts custom-invalid fallback → MTD');
  // timeframe.ts:455 (parseTimeframeParam custom-invalid)
  assert(/falling back to 'MTD'[\s\S]{0,120}timeframe:\s*['"]MTD['"]/.test(tf),
    '(13b) timeframe.ts parseTimeframeParam custom-invalid fallback → MTD');
  // timeframe.ts:459 (URL trống)
  assert(/Không có gì[\s\S]{0,120}timeframe:\s*['"]MTD['"]/.test(tf),
    '(13c) timeframe.ts URL trống fallback → MTD');
  // PhaseAShell.tsx (defaultTf prop default) — was layout.tsx:42 before HF-2 δ.0.1
  assert(/defaultTf\s*=\s*['"]MTD['"]\s*\}\s*:\s*PhaseAShellProps/.test(layout),
    '(13d) analytics-hub/_components/PhaseAShell.tsx defaultTf = MTD');
}

// (14) grep `totalPayPeriodUsd` trong cockpit/team/four-tile/total-pay = 0
// (D227 GUARD · rename KHÔNG được tràn ngoài TopProjectRow)
console.log('\n▪ (14) totalPayPeriodUsd 0 hit ngoài TopProjectRow (D227 GUARD)');
{
  const forbidden = [
    'src/lib/cockpit',
    'src/lib/team',
    'src/lib/analytics/four-tile.ts',
    'src/app/(dash)/analytics-hub/total-pay',
  ];
  function walkGrep(target, needle) {
    
    const st = statSync(target);
    if (st.isFile()) {
      const src = readFileSync(target, 'utf8');
      return src.includes(needle) ? [target] : [];
    }
    const results = [];
    for (const e of readdirSync(target, { withFileTypes: true })) {
      const full = join(target, e.name);
      if (e.isDirectory()) results.push(...walkGrep(full, needle));
      else if (/\.(tsx?|jsx?|mjs|mts)$/.test(e.name) && readFileSync(full, 'utf8').includes(needle)) {
        results.push(full);
      }
    }
    return results;
  }
  const hits = forbidden.flatMap((t) => walkGrep(resolve(process.cwd(), t), 'totalPayPeriodUsd'));
  eq(hits.length, 0, `(14) 0 hit \`totalPayPeriodUsd\` ngoài TopProjectRow (thấy: ${hits.join(',')})`);
}

// (15) grep -c totalPayUsd fetch-data.ts ngoài queryTopProjects = 18
// (D227 · giữ nguyên lifetime ngoài — CẤM tràn rename ra ngoài TopProjectRow)
// K-DASH-V2-CHART (2026-09-07 · Ambig-3) · queryMonthlyPL rewritten with
// 14-month window split into current+prev slices · adds 1 totalPayUsd
// reference at the intermediate allRows.map (spread into currentSlice.map
// return). 17→18 accepted per D317 vế a · line-count-based ratchet.
console.log('\n▪ (15) totalPayUsd đếm-dòng NGOÀI queryTopProjects = 18 (D227 GUARD)');
{
  // Đo DÒNG khớp (grep -c), KHÔNG đếm hit — MASTER FIX-1 dùng awk đếm dòng.
  const lines = dashFetchSrc.split('\n');
  // Xác định range queryTopProjects hiện tại.
  const startIdx = lines.findIndex((l) => /async function queryTopProjects/.test(l));
  let endIdx = startIdx;
  if (startIdx >= 0) {
    // Cân bằng `{}` từ dòng chứa `{` mở đầu thân hàm.
    let bDepth = 0;
    for (let i = startIdx; i < lines.length; i++) {
      const l = lines[i];
      for (const ch of l) { if (ch === '{') bDepth++; else if (ch === '}') bDepth--; }
      if (bDepth === 0 && i > startIdx) { endIdx = i; break; }
    }
  }
  const outsideLines = lines.filter((_, i) => i < startIdx || i > endIdx);
  const outsideMatchLines = outsideLines.filter((l) => /\btotalPayUsd\b/.test(l));
  eq(outsideMatchLines.length, 18,
    `(15) totalPayUsd dòng NGOÀI queryTopProjects = 18 (thấy: ${outsideMatchLines.length}) · đụng vào là số này đổi`);
}

// (20) 0 lần đọc AccountStatementPeriod.closedAt trong đường tính Top Projects
console.log('\n▪ (20) 0 lần đọc closedAt trên bảng SAO KÊ trong đường tính Top Projects (D253)');
{
  // Chỉ neo trong `select:` block của lời gọi `prisma.accountStatementPeriod.findMany`
  // (cột không có writer ⇒ mọi hàng vĩnh viễn "đang chạy"). Comment mô tả cột
  // hợp lệ, chỉ code đọc mới cấm.
  function stripAll(src) {
    return src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '')
      .replace(/([^:'"])\/\/.*$/gm, '$1'); // inline comments (không sau `:` hoặc quote)
  }
  function hasClosedAtInStatementSelect(src) {
    const stripped = stripAll(src);
    // Tìm mọi `accountStatementPeriod.findMany({...})` (không cross-line quá xa)
    const re = /accountStatementPeriod\.findMany\s*\(\s*\{[\s\S]*?select\s*:\s*\{([\s\S]*?)\}/g;
    let m;
    while ((m = re.exec(stripped)) !== null) {
      if (/\bclosedAt\s*:\s*true\b/.test(m[1])) return true;
    }
    return false;
  }
  const helperSrc = readFileSync(resolve(process.cwd(), 'src/lib/analytics/statement-period.mjs'), 'utf8');
  if (hasClosedAtInStatementSelect(queryTopProjectsBlock))
    bad('(20a) queryTopProjects select có closedAt trên statement (cột không writer)');
  else ok('(20a) queryTopProjects 0 lần select closedAt trên statement');
  if (hasClosedAtInStatementSelect(helperSrc))
    bad('(20b) statement-period.mjs select có closedAt trên statement');
  else ok('(20b) statement-period.mjs 0 lần select closedAt trên statement (helper thuần · không chạm DB)');
}

// (21) closedAt lấy từ payAccounts đã có, 0 truy vấn mới (D251 BỔ SUNG DoD 21)
console.log('\n▪ (21) closedAt lấy từ payAccounts, 0 truy vấn mới');
{
  // payAccounts select có closedAt
  assert(/payAccounts[\s\S]{0,200}select:\s*\{[^}]*closedAt/.test(queryTopProjectsBlock),
    '(21a) payAccounts select có closedAt (không thêm truy vấn thứ hai)');
  // Không có findMany khác cho GoogleAdsAccount trong queryTopProjects
  const gaFindMany = (queryTopProjectsBlock.match(/googleAdsAccount\.findMany/g) ?? []).length;
  eq(gaFindMany, 1, `(21b) queryTopProjects có duy nhất 1 lời gọi googleAdsAccount.findMany (thấy: ${gaFindMany})`);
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
// ⓐ PHA 2 · fetch-data.ts queryTopProjects — thêm 1 ref `adsSpendAccrualUsd`:
//     void ({ adsSpendAccrualUsd: 0 });
//   ⇒ (8) ĐỎ (γ khai tử · D207 vế ③ đóng).
//
// ⓔ PHA 2 · fetch-data.ts queryTopProjects — bỏ orderBy statement query:
//     // orderBy: [{ accountId: 'asc' }, { year: 'asc' }, { month: 'asc' }],
//   ⇒ (11c) ĐỎ (D211 · take + orderBy = xác định).
//
// ⓗ PHA 2 · fetch-data.ts — thêm 1 dòng ref `totalPayUsd` NGOÀI queryTopProjects:
//     void ({ totalPayUsd: 0 });
//   ⇒ (15) ĐỎ (số dòng 17 → 18/19 · D227 GUARD chống tràn rename).
//
// ⓘ PHA 2 · cockpit/types.ts — đổi `totalPayUsd` sang `totalPayPeriodUsd`:
//     // totalPayPeriodUsd: number; (thay totalPayUsd)
//   ⇒ (14) ĐỎ (D227 GUARD · rename KHÔNG được tràn ngoài TopProjectRow).
//
// ⓜ PHA 2 · statement-period.mjs::isAccountRunningMonth — bỏ vế (a) lịch:
//     return account.closedAt == null;
//   ⇒ (18) ĐỎ (D251/D253 · phải kiểm CẢ HAI vế).
//
// ⓝ PHA 2 · statement-period.mjs::isAccountRunningMonth — bỏ vế (b) closedAt:
//     // if (account.closedAt != null) return false;
//   ⇒ (17) ĐỎ (D251/D253 · phải kiểm CẢ HAI vế).
//
// ⓞ PHA 2 · test §E ca (19) — dùng "đa số CID đã chốt ⇒ chốt":
//     const rowRunning = numRunning > accounts.length / 2;
//   ⇒ (19) ĐỎ (D251 · còn 1 CID chạy ⇒ hàng CHẠY, không phải đa số quyết).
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
