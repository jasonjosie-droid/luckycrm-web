// K10 · MỐC KỲ CHO TIỀN ĐÃ TRẢ (2026-08-15) — source-truth guard 4 nhóm bất biến.
//
// D31 · D83 (Jason chốt 15/08 · L22) — bịt khe hở schema 2026-08-05 khiến
// `pickPrevBaseline` phải mượn `totalSpendAmountUsd` cho VẾ CASH — trộn hệ
// (§N6 luật ghép hệ). K10 thêm cột `BillingSnapshot.paymentsTotalUsd` + hàm
// `pickPrevPaymentsBaseline` (khuôn `pickPrevNetCostBaseline` K8a), rồi
// chuyển 2 caller (total-pay + net-profit vế cash) sang picker cùng hệ.
//
// Bất biến 4 nhóm:
//   (a) BillingSnapshot có field `paymentsTotalUsd`; sync-upsert.ts ghi cột đó
//       ở billingSnapshot.create (V2 · để period-diff cash cùng hệ 2 vế).
//   (b) `pickPrevPaymentsBaseline` tồn tại · đọc `s.paymentsTotalUsd` · ÂM:
//       KHÔNG tham chiếu `totalSpendAmountUsd` (chống fallback trộn hệ §N6).
//   (c) 2 page (total-pay + net-profit) dùng `pickPrevPaymentsBaseline` cho
//       vế cash; ÂM: không page nào lấy `totalSpendAmountUsd` làm mốc.
//   (d) ÂM · CHỐNG LẪN 2 VẾ ở net-profit: `prevBaselineUsd` ← payments (cash) ·
//       `prevAdsNetCostBaselineUsd` ← netCost (accrual). Không hoán đổi.
//
// stripComments TRƯỚC khi regex — header các file mới ĐỀU nhắc
// `totalSpendAmountUsd`/`paymentsTotalUsd` trong doc-comment; không strip thì
// guard bắn tay (§4b luật `feedback_source_truth_guard_regex_anchors`).
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều — RAW dán trong ship report.
// Restore bằng `cp` từ scratchpad NGOÀI `lucky-crm/` — CẤM `git checkout --`
// (feedback_never_git_checkout_uncommitted).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const SCHEMA_PATH      = join(ROOT, 'prisma/schema.prisma');
const SYNC_PATH        = join(ROOT, 'src/lib/sync-upsert.ts');
const PERIOD_PATH      = join(ROOT, 'src/lib/analytics/period-diff.ts');
const TOTAL_PAY_PATH   = join(ROOT, 'src/app/(dash)/analytics-hub/total-pay/page.tsx');
const NET_PROFIT_PATH  = join(ROOT, 'src/app/(dash)/analytics-hub/net-profit/page.tsx');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K10 · MỐC KỲ CHO TIỀN ĐÃ TRẢ · guard');

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

const schemaCode   = readFileSync(SCHEMA_PATH, 'utf8'); // prisma: giữ raw
const syncCode     = stripComments(readFileSync(SYNC_PATH, 'utf8'));
const periodCode   = stripComments(readFileSync(PERIOD_PATH, 'utf8'));
const totalPayCode = stripComments(readFileSync(TOTAL_PAY_PATH, 'utf8'));
const netProfitCode = stripComments(readFileSync(NET_PROFIT_PATH, 'utf8'));

// ─── (a) BillingSnapshot có paymentsTotalUsd · sync-upsert ghi ───────────────
console.log('\n▪ (a) BillingSnapshot có cột paymentsTotalUsd · sync-upsert ghi khi tạo snapshot');

// (a1) schema.prisma: model BillingSnapshot chứa field paymentsTotalUsd.
const bsBlockMatch = schemaCode.match(/model\s+BillingSnapshot\s*\{([\s\S]*?)\n\}/);
assert(bsBlockMatch !== null, '(a1) schema.prisma · tìm thấy block model BillingSnapshot');
const bsBlock = bsBlockMatch ? bsBlockMatch[1] : '';
assert(
  /\bpaymentsTotalUsd\s+Decimal\?/.test(bsBlock),
  '(a2) BillingSnapshot có field `paymentsTotalUsd Decimal?` (K10 V1)',
);
// Đối xứng K8a: netCostUsd VẪN CÒN (chống drift ngược K10 làm mất K8a).
assert(
  /\bnetCostUsd\s+Decimal\?/.test(bsBlock),
  '(a3) BillingSnapshot vẫn còn `netCostUsd Decimal?` (K8a · chống drift K10)',
);

// (a4) sync-upsert.ts: billingSnapshot.create data chứa paymentsTotalUsd.
const createBlockMatch = syncCode.match(/prisma\.billingSnapshot\.create\s*\(\s*\{[\s\S]*?data:\s*\{([\s\S]*?)\}\s*,?\s*\}\s*\)/);
assert(createBlockMatch !== null, '(a4) sync-upsert.ts · tìm thấy prisma.billingSnapshot.create({ data: {…} })');
const dataBlock = createBlockMatch ? createBlockMatch[1] : '';
assert(
  /\bpaymentsTotalUsd\s*:/.test(dataBlock),
  '(a5) billingSnapshot.create data.paymentsTotalUsd được ghi (K10 V2)',
);
// Đối xứng: netCostUsd vẫn ghi (chống drift ngược).
assert(
  /\bnetCostUsd\s*:/.test(dataBlock),
  '(a6) billingSnapshot.create data.netCostUsd vẫn ghi (K8a · chống drift K10)',
);

// ─── (b) pickPrevPaymentsBaseline: đọc paymentsTotalUsd · KHÔNG mượn spend ───
console.log('\n▪ (b) pickPrevPaymentsBaseline đọc paymentsTotalUsd · ÂM: KHÔNG totalSpendAmountUsd (chống trộn hệ · §N6)');

const pickPaymentsMatch = periodCode.match(/export\s+function\s+pickPrevPaymentsBaseline\s*\([^)]*\)[^{]*\{([\s\S]*?)\n\}/);
assert(
  pickPaymentsMatch !== null,
  '(b1) period-diff.ts · tìm thấy pickPrevPaymentsBaseline (K10 V3)',
);
const pickBody = pickPaymentsMatch ? pickPaymentsMatch[1] : '';
assert(
  /s\.paymentsTotalUsd\b/.test(pickBody),
  '(b2) pickPrevPaymentsBaseline đọc s.paymentsTotalUsd (vế prev cùng hệ với vế curr = ga.paymentsTotalUsd)',
);
assert(
  !/totalSpendAmountUsd/.test(pickBody),
  '(b3) ÂM · pickPrevPaymentsBaseline KHÔNG tham chiếu totalSpendAmountUsd (chống fallback trộn hệ · §N6 · đối xứng K8a)',
);
assert(
  !/netCostUsd/.test(pickBody),
  '(b4) ÂM · pickPrevPaymentsBaseline KHÔNG tham chiếu netCostUsd (chống trộn hệ accrual)',
);

// ─── (c) 2 page dùng pickPrevPaymentsBaseline cho vế cash · ÂM totalSpendAmountUsd ─
console.log('\n▪ (c) 2 page (total-pay + net-profit) dùng pickPrevPaymentsBaseline cho vế cash · ÂM: KHÔNG page nào còn mượn totalSpendAmountUsd làm mốc');

// (c1) total-pay: có `prev = pickPrevPaymentsBaseline(...)`.
assert(
  /const\s+prev\s*=\s*pickPrevPaymentsBaseline\s*\(/.test(totalPayCode),
  '(c1) total-pay/page.tsx: `const prev = pickPrevPaymentsBaseline(...)` (K10 V4a)',
);

// (c2) net-profit: `prevBaselineUsd: pickPrevPaymentsBaseline(...)`.
assert(
  /prevBaselineUsd\s*:\s*pickPrevPaymentsBaseline\s*\(/.test(netProfitCode),
  '(c2) net-profit/page.tsx: `prevBaselineUsd: pickPrevPaymentsBaseline(...)` (K10 V4b · vế cash)',
);

// (c3-ÂM) total-pay: KHÔNG có tham chiếu totalSpendAmountUsd nào (cash-only page).
assert(
  !/totalSpendAmountUsd/.test(totalPayCode),
  '(c3-ÂM) total-pay: KHÔNG còn tham chiếu totalSpendAmountUsd (K10 bịt khe hở · §N6)',
);

// (c4-ÂM) net-profit: KHÔNG có totalSpendAmountUsd (K8b đã dọn accrual + K10 dọn cash).
assert(
  !/totalSpendAmountUsd/.test(netProfitCode),
  '(c4-ÂM) net-profit: KHÔNG còn tham chiếu totalSpendAmountUsd (K8b accrual + K10 cash · §N6)',
);

// ─── (d) ÂM · CHỐNG LẪN 2 VẾ ở net-profit: cash ≠ accrual ───────────────────
console.log('\n▪ (d) ÂM · net-profit KHÔNG hoán đổi 2 vế: prevBaselineUsd = CASH (payments) · prevAdsNetCostBaselineUsd = ACCRUAL (netCost)');

// (d1) prevBaselineUsd PHẢI populate từ pickPrevPaymentsBaseline (khớp c2).
// Đã kiểm ở (c2) — neo dương xác nhận.
// (d2-ÂM) prevBaselineUsd KHÔNG được populate từ pickPrevNetCostBaseline (trộn hệ ngược).
assert(
  !/prevBaselineUsd\s*:\s*pickPrevNetCostBaseline\s*\(/.test(netProfitCode),
  '(d2-ÂM) net-profit: prevBaselineUsd KHÔNG nhận từ pickPrevNetCostBaseline (cash≠accrual · §N6)',
);

// (d3) prevAdsNetCostBaselineUsd PHẢI populate từ pickPrevNetCostBaseline.
assert(
  /prevAdsNetCostBaselineUsd\s*:\s*pickPrevNetCostBaseline\s*\(/.test(netProfitCode),
  '(d3) net-profit: prevAdsNetCostBaselineUsd = pickPrevNetCostBaseline(...) (K8a · vế accrual)',
);

// (d4-ÂM) prevAdsNetCostBaselineUsd KHÔNG được populate từ pickPrevPaymentsBaseline (trộn hệ xuôi).
assert(
  !/prevAdsNetCostBaselineUsd\s*:\s*pickPrevPaymentsBaseline\s*\(/.test(netProfitCode),
  '(d4-ÂM) net-profit: prevAdsNetCostBaselineUsd KHÔNG nhận từ pickPrevPaymentsBaseline (accrual≠cash · §N6)',
);

// (d5-ÂM) prevAdsNetCostBaselineUsd KHÔNG được populate từ pickPrevBaseline legacy.
assert(
  !/prevAdsNetCostBaselineUsd\s*:\s*pickPrevBaseline\s*\(/.test(netProfitCode),
  '(d5-ÂM) net-profit: prevAdsNetCostBaselineUsd KHÔNG nhận từ pickPrevBaseline (legacy · §N6)',
);

console.log('');
console.log(`==================================`);
console.log(`  ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
