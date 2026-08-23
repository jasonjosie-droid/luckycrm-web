// K8a · CANON TIỀN v2 · LÕI (2026-08-15) — source-truth guard 5 nhóm bất biến.
//
// D31 (Jason chốt 14/08 · L19) đổi định nghĩa chỉ số gốc:
//   Total Ads ≡ NetCost — 1 tên · 1 số · nguồn netCostUsd cột LPP ghi từ
//   Billing Details của Google. Tax & Fee bỏ khỏi BỀ MẶT nhưng vẫn phải nằm
//   TRONG phép cộng (bỏ dữ liệu = Total Ads sai ngay · §J D31).
//   D81: dùng thẳng cột netCostUsd, CẤM tự cộng 4 vế (RULE-3 · bản-thứ-hai).
//
// Bất biến 5 nhóm:
//   (a) formulas.mjs · HF-1 (D210 · 23/08): alias `totalAds()` đã XOÁ. Bất
//       biến RULE-3 một-thân giữ nguyên nhưng NEO ĐỔI: `deriveMetrics` output
//       key `netCostOfferUsd` gọi thẳng `netCost(money)` — KHÔNG chép thân
//       (không tham chiếu spendTotalUsd/otherCostUsd trực tiếp trong assignment).
//   (b) fetch-data.ts:~988: `netCostWorkspaceUsd` dùng netCostUsd (D81 · dùng cột
//       Google-đã-cho-sẵn) HOẶC chứa adjustment+fees. CẤM dạng chỉ
//       `spend + otherCost` (CANON v1 cũ).
//   (c) BillingSnapshot có `netCostUsd`; sync-upsert.ts ghi cột đó ở
//       billingSnapshot.create (V3 · để period-diff accrual cùng hệ 2 vế).
//   (d) period-diff.ts: header + sumPeriodDiff đường D31 dùng netCostUsd cả 2
//       vế · pickPrevNetCostBaseline đọc netCostUsd (KHÔNG totalSpendAmountUsd
//       — trộn hệ tái phạm §N6). ÂM: nhánh D31 accrual không tham chiếu
//       `totalSpendAmountUsd`.
//   (e) ÂM · D31 — `feesTotalUsd` và `adjustmentTotalUsd` VẪN nằm trong phép
//       cộng (rowNet fallback ở fetch-data:~995). Chống hiểu nhầm "bỏ tax&fee
//       khỏi bề mặt" thành "gỡ khỏi công thức" · PLAN §8 R9.
//
// stripComments TRƯỚC khi regex — header các file mới đều nói về
// `totalSpendAmountUsd` / `netCostUsd` trong comment; nếu không strip, guard
// tự bắn tay (§4b luật `feedback_source_truth_guard_regex_anchors`).
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều — dán RAW ĐỎ + XANH trong ship
// report. Restore bằng `cp` từ scratchpad NGOÀI thư mục biên dịch — CẤM
// `git checkout --` (feedback_never_git_checkout_uncommitted).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const FORMULAS_PATH  = join(ROOT, 'src/lib/cockpit/formulas.mjs');
const FETCH_PATH     = join(ROOT, 'src/lib/dashboard/fetch-data.ts');
const SCHEMA_PATH    = join(ROOT, 'prisma/schema.prisma');
const SYNC_PATH      = join(ROOT, 'src/lib/sync-upsert.ts');
const PERIOD_PATH    = join(ROOT, 'src/lib/analytics/period-diff.ts');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K8a · CANON TIỀN v2 · LÕI guard');

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

const formulasCode = stripComments(readFileSync(FORMULAS_PATH, 'utf8'));
const fetchCode    = stripComments(readFileSync(FETCH_PATH, 'utf8'));
const schemaCode   = readFileSync(SCHEMA_PATH, 'utf8'); // prisma comments = separate lexeme; giữ để đọc block
const syncCode     = stripComments(readFileSync(SYNC_PATH, 'utf8'));
const periodCode   = stripComments(readFileSync(PERIOD_PATH, 'utf8'));

// ─── (a) formulas.mjs · netCostOfferUsd ≡ netCost · 1 THÂN (HF-1 · D210) ────
console.log('\n▪ (a) formulas.mjs · deriveMetrics netCostOfferUsd gọi thẳng netCost · RULE-3 (1 thân)');

// HF-1 (D210 · 23/08): alias `totalAds()` XOÁ. Bất biến "Total Ads ≡ NetCost"
// giờ neo vào output key `netCostOfferUsd` của `deriveMetrics` — nó phải gọi
// THẲNG `netCost(money)`, không chép thân, không đi vòng qua alias thứ hai.
// ÂM: assignment KHÔNG được chứa spendTotalUsd/otherCostUsd trực tiếp.
// GUARD LANDMINE D210: assert alias `totalAds` KHÔNG xuất hiện dưới bất kỳ
// dạng nào (không có `export function totalAds`, không có `totalAds(m|money)`
// trong deriveMetrics) — chống hồi sinh alias thứ hai (LUẬT MẸ).
assert(
  !/export\s+function\s+totalAds\s*\(/.test(formulasCode),
  '(a0) formulas.mjs · alias `totalAds` XOÁ (D210 landmine · không có export)',
);

// Bắt block function deriveMetrics — { ... } (dùng greedy vì thân dài nhưng
// đóng bằng `}\n` đầu tiên ở indent 0 · match tới `};`).
const deriveMatch = formulasCode.match(/export\s+function\s+deriveMetrics\s*\([^)]*\)\s*\{([\s\S]*?)\n\}/);
assert(
  deriveMatch !== null,
  '(a1) formulas.mjs · tìm thấy block function deriveMetrics',
);
const deriveBody = deriveMatch ? deriveMatch[1] : '';
// Tìm dòng gán `netCostOfferUsd: <expr>` bên trong deriveMetrics
const netCostOfferAssign = deriveBody.match(/netCostOfferUsd\s*:\s*([^,\n]+)/);
assert(
  netCostOfferAssign !== null,
  '(a2) deriveMetrics · tìm thấy assignment `netCostOfferUsd: …`',
);
const assignExpr = netCostOfferAssign ? netCostOfferAssign[1] : '';
assert(
  /\bnetCost\s*\(/.test(assignExpr),
  '(a3) `netCostOfferUsd` GỌI netCost(...) — hợp nhất 1 thân (D31 · RULE-3)',
);
assert(
  !/\bspendTotalUsd\b/.test(assignExpr) && !/\botherCostUsd\b/.test(assignExpr),
  '(a4) `netCostOfferUsd` KHÔNG tham chiếu spendTotalUsd/otherCostUsd trực tiếp (chống chép thân · RULE-3)',
);

// netCost giữ 4 vế đủ · CANON §2 bất biến (không đổi ở K8a nhưng ghim để mutation
// "gỡ 1 vế" bị bắt).
const netCostMatch = formulasCode.match(/export\s+function\s+netCost\s*\([^)]*\)\s*\{([^}]*)\}/);
assert(netCostMatch !== null, '(a5) formulas.mjs · tìm thấy block function netCost');
const netCostBody = netCostMatch ? netCostMatch[1] : '';
for (const field of ['spendTotalUsd', 'otherCostUsd', 'adjustmentTotalUsd', 'feesTotalUsd']) {
  assert(
    new RegExp(`\\b${field}\\b`).test(netCostBody),
    `(a6) netCost body chứa ${field} — 4 vế đủ (CANON §2)`,
  );
}

// ─── (b) fetch-data.ts · netCostWorkspaceUsd D81 (netCostUsd) ───────────────
// HF-1 (D208 · 23/08) · rename local var totalAdsUsd → netCostWorkspaceUsd
// (v2 per-workspace grain). BẤT BIẾN D031/D081 GIỮ NGUYÊN: biểu thức RHS phải
// dùng netCostUsd (cột lưu), CẤM tự cộng 4 vế lại (RULE-3 · D210).
console.log('\n▪ (b) fetch-data.ts · netCostWorkspaceUsd dùng netCostUsd (D81) · CẤM dạng chỉ spend+otherCost');

// Bắt block giá trị đầu tiên của `netCostWorkspaceUsd`.
const netCostWorkspaceUsdExpr = fetchCode.match(/const\s+netCostWorkspaceUsd\s*=\s*([^;]+);/);
assert(
  netCostWorkspaceUsdExpr !== null,
  '(b1) fetch-data.ts · tìm thấy khai báo `const netCostWorkspaceUsd = …;` (rename D208)',
);
const expr = netCostWorkspaceUsdExpr ? netCostWorkspaceUsdExpr[1] : '';
// D31 chấp nhận: (i) dùng netCostUsd HOẶC (ii) chứa cả adjustment + fees.
const usesNetCost   = /\bnetCostUsd\b/.test(expr);
const hasAdjAndFees = /\badjustmentTotalUsd\b/.test(expr)
                    && /\b(feesTotalUsd|feeAmountUsd|taxAmountUsd)\b/.test(expr);
assert(
  usesNetCost || hasAdjAndFees,
  '(b2) netCostWorkspaceUsd chứa netCostUsd HOẶC (adjustment + fees) — D31 (Total Ads ≡ NetCost)',
);
// ÂM: cấm biểu thức đúng dạng `sumUsdBucket(…,'spendTotalUsd') + sumUsdBucket(…,'otherCostUsd')`
// (CANON v1 cũ · Jason 06/08). Cho phép biểu thức mới nào cũng được miễn thoả (b2).
const legacyExactPattern = /sumUsdBucket\(\s*accounts\s*,\s*'spendTotalUsd'\s*\)\s*\+\s*sumUsdBucket\(\s*accounts\s*,\s*'otherCostUsd'\s*\)/;
assert(
  !legacyExactPattern.test(expr),
  '(b3) netCostWorkspaceUsd KHÔNG còn dạng legacy CANON v1 (spend+otherCost bucket cộng nhau)',
);

// ─── (c) BillingSnapshot có netCostUsd · sync-upsert ghi ─────────────────────
console.log('\n▪ (c) BillingSnapshot có cột netCostUsd · sync-upsert ghi khi tạo snapshot');

// (c1) schema.prisma: block `model BillingSnapshot { … }` chứa field netCostUsd.
// Bắt block bằng greedy đến `^}$` (prisma indent style). Không strip comment
// prisma (giữ nguyên) — regex neo `netCostUsd` là literal, comment không ăn.
const bsBlockMatch = schemaCode.match(/model\s+BillingSnapshot\s*\{([\s\S]*?)\n\}/);
assert(bsBlockMatch !== null, '(c1) schema.prisma · tìm thấy block model BillingSnapshot');
const bsBlock = bsBlockMatch ? bsBlockMatch[1] : '';
assert(
  /\bnetCostUsd\s+Decimal\?/.test(bsBlock),
  '(c2) BillingSnapshot có field `netCostUsd Decimal?` (K8a V3a)',
);

// (c3) sync-upsert.ts: block billingSnapshot.create — data chứa `netCostUsd:`.
const createBlockMatch = syncCode.match(/prisma\.billingSnapshot\.create\s*\(\s*\{[\s\S]*?data:\s*\{([\s\S]*?)\}\s*,?\s*\}\s*\)/);
assert(createBlockMatch !== null, '(c3) sync-upsert.ts · tìm thấy prisma.billingSnapshot.create({ data: {…} })');
const dataBlock = createBlockMatch ? createBlockMatch[1] : '';
assert(
  /\bnetCostUsd\s*:/.test(dataBlock),
  '(c4) billingSnapshot.create data.netCostUsd được ghi (K8a V3c)',
);

// ─── (d) period-diff.ts · accrual 2 vế netCost cùng hệ ──────────────────────
console.log('\n▪ (d) period-diff.ts · accrual 2 vế netCost cùng hệ · ÂM: không totalSpendAmountUsd ở vế prev accrual');

// (d1) pickPrevNetCostBaseline function đọc `s.netCostUsd` (KHÔNG totalSpendAmountUsd).
const pickNetCostMatch = periodCode.match(/export\s+function\s+pickPrevNetCostBaseline\s*\([^)]*\)[^{]*\{([\s\S]*?)\n\}/);
assert(
  pickNetCostMatch !== null,
  '(d1) period-diff.ts · tìm thấy pickPrevNetCostBaseline (K8a V3d)',
);
const pickBody = pickNetCostMatch ? pickNetCostMatch[1] : '';
assert(
  /s\.netCostUsd\b/.test(pickBody),
  '(d2) pickPrevNetCostBaseline đọc s.netCostUsd (vế prev cùng hệ với vế curr)',
);
assert(
  !/totalSpendAmountUsd/.test(pickBody),
  '(d3) ÂM · pickPrevNetCostBaseline KHÔNG tham chiếu totalSpendAmountUsd (chống trộn hệ · §N6)',
);

// (d4) sumPeriodDiff · nhánh D31 dùng cặp field netCost. Bắt block đến `\n}`.
const sumMatch = periodCode.match(/export\s+function\s+sumPeriodDiff\s*\([^)]*\)[^{]*\{([\s\S]*?)\n\}/);
assert(sumMatch !== null, '(d4) period-diff.ts · tìm thấy sumPeriodDiff');
const sumBody = sumMatch ? sumMatch[1] : '';
assert(
  /\bcurrAdsNetCostUsd\b/.test(sumBody) && /\bprevAdsNetCostBaselineUsd\b/.test(sumBody),
  '(d5) sumPeriodDiff dùng cặp field D31: currAdsNetCostUsd + prevAdsNetCostBaselineUsd',
);

// (d6) ÂM cứng: khi nhánh D31 đang active (d31Active), phép trừ tính adsBase
// KHÔNG được đọc totalSpendAmountUsd. Neo: đoạn tính `adsBase` chứa
// `prevAdsNetCostBaselineUsd` chứ KHÔNG chứa `totalSpendAmountUsd`.
const adsBaseMatch = sumBody.match(/adsBase\s*=\s*d31Active[\s\S]*?;/);
assert(adsBaseMatch !== null, '(d6) sumPeriodDiff · tìm thấy biểu thức adsBase = d31Active ? … : …');
const adsBaseExpr = adsBaseMatch ? adsBaseMatch[0] : '';
assert(
  !/totalSpendAmountUsd/.test(adsBaseExpr),
  '(d7) ÂM · biểu thức adsBase KHÔNG tham chiếu totalSpendAmountUsd (nhánh D31 cùng hệ 2 vế)',
);

// ─── (e) ÂM · D31 · feesTotalUsd + adjustmentTotalUsd VẪN nằm trong phép cộng ─
console.log('\n▪ (e) ÂM · feesTotalUsd + adjustmentTotalUsd VẪN nằm trong phép cộng · chống hiểu nhầm bỏ tax&fee = gỡ khỏi công thức (R9)');

// Bắt block `const rowNet = …;` trong fetch-data.ts (rowNet fallback ở loop
// unpaid ~995). rowNet chính là netCost per-row của caller — phải chứa cả 4 vế
// (spend + other + adj + fees) sau K8a.
const rowNetMatch = fetchCode.match(/const\s+rowNet\s*=\s*([^;]+);/);
assert(rowNetMatch !== null, '(e1) fetch-data.ts · tìm thấy khai báo `const rowNet = …;` (rowNet unpaid fallback)');
const rowNetExpr = rowNetMatch ? rowNetMatch[1] : '';
assert(
  /\bfeesTotalUsd\b/.test(rowNetExpr),
  '(e2) ÂM · rowNet chứa feesTotalUsd — fees VẪN trong phép cộng (D31 · bỏ bề mặt ≠ gỡ khỏi công thức)',
);
assert(
  /\badjustmentTotalUsd\b/.test(rowNetExpr),
  '(e3) ÂM · rowNet chứa adjustmentTotalUsd — adjustment VẪN trong phép cộng (D31)',
);
// Không neo thứ tự — mutation "đổi thứ tự số hạng" phải giữ XANH.

console.log('');
console.log(`==================================`);
console.log(`  ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
