// project-cockpit · Phase C (2026-08-10) — 6 công thức + mask + rò suy diễn + INV-1.
//
// 🟥 CẤU TRÚC 4 lớp (mirror pattern cockpit-b-period-null-omit.test.mjs):
//   §0 · SOURCE-TRUTH — đọc src/lib/cockpit/formulas.mjs + mask.ts thật,
//                        assert exports + keys (bằng chứng chính).
//   §1 · FORMULAS · dump VND (CID 7007082921 · 2026-05) + KRW (CID 8313974796
//                    2026-06) đối chiếu BILLING_CANON §2 tuyệt đối.
//   §2 · MASK · 2 case STAFF (LEADER giữ nguyên · STAFF null cả EPC/ROI/…)
//   §3 · RÒ SUY DIỄN · payload STAFF — mọi phép ±×÷ giữa các trường còn lại
//                       KHÔNG tái tạo được doanh thu.
//   §4 · GUARD INV-1 · SQL guard shape + cờ payload structure.
//   §5 · DOMAIN-NORMALIZE · 1 nguồn duy nhất + 10 case chuẩn hoá.
//
// Import trực tiếp từ formulas.mjs — KHÔNG mirror inline (đúng luật
// [[feedback_second_copy_always_drifts]]).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// HF-1 (D210 · 23/08): alias `totalAds` đã XOÁ khỏi formulas.mjs. Consumer
// gọi thẳng `netCost(money)`; output key ở `deriveMetrics` là `netCostOfferUsd`.
import {
  netCost,
  totalPay,
  unpaid,
  epc,
  marginPerClickAccrual,
  marginPerClickCash,
  roiAccrual,
  roiCash,
  accrualPL,
  cashPL,
  deriveMetrics,
} from '../src/lib/cockpit/formulas.mjs';
import { normalizeDomain } from '../src/lib/domain-normalize.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }
function close(actual, expected, eps, msg) {
  if (actual == null || !Number.isFinite(actual)) return bad(`${msg}: got ${actual}, not finite`);
  const d = Math.abs(actual - expected);
  if (d <= eps) ok(`${msg} (${actual} ≈ ${expected})`);
  else bad(`${msg} expected ${expected} ±${eps}, got ${actual}, diff ${d}`);
}
function eq(a, b, m) { a === b ? ok(`${m} → ${JSON.stringify(a)}`) : bad(`${m} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }

console.log('\n▶ cockpit-c · formulas + mask + rò suy diễn + INV-1 + domain-normalize');

// ═══════════════════════════════════════════════════════════════════════════
// §0 · SOURCE-TRUTH — assert file layout thật
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §0 · source-truth guard — đọc formulas.mjs + mask.ts + fetch-data.ts');

const formulasSrc = readFileSync(join(SRC, 'lib', 'cockpit', 'formulas.mjs'), 'utf8');
const maskSrc = readFileSync(join(SRC, 'lib', 'cockpit', 'mask.ts'), 'utf8');
const cockpitFetchSrc = readFileSync(join(SRC, 'lib', 'cockpit', 'fetch-data.ts'), 'utf8');
const dashFetchSrc = readFileSync(join(SRC, 'lib', 'dashboard', 'fetch-data.ts'), 'utf8');

// (0-a) formulas.mjs phải export đủ 10 hàm canonical (HF-1 D210: alias
// `totalAds` XOÁ · deriveMetrics gọi thẳng netCost).
const mustExport = [
  'netCost', 'totalPay', 'unpaid',
  'epc', 'marginPerClickAccrual', 'marginPerClickCash',
  'roiAccrual', 'roiCash', 'accrualPL', 'cashPL', 'deriveMetrics',
];
// HF-1 D210 guard landmine · alias `totalAds` KHÔNG được hồi sinh.
assert(
  !/export\s+function\s+totalAds\s*\(/.test(formulasSrc),
  '(0-a2) formulas.mjs · alias `totalAds` XOÁ (D210 landmine)',
);
for (const name of mustExport) {
  const re = new RegExp(`export\\s+function\\s+${name}\\b`);
  assert(re.test(formulasSrc), `formulas.mjs export function ${name}`);
}

// (0-b) mask.ts STAFF_MASKED_KEYS phải chứa ĐÚNG 10 khoá suy diễn được doanh thu.
//
// 🟥 Vòng SỬA 2026-08-11 (Jason chốt lại · vòng trước sai): mask từng bị mở
// rộng thành 12 keys (thêm feesTotalUsd + adjustmentTotalUsd). Đảo lại: chúng
// là cấu phần chi phí, cùng bản chất netCost/totalAds — L-2c chỉ áp cho DOANH
// THU và số SUY DIỄN ra doanh thu. Guard này CHẶN CẢ HAI CHIỀU:
//   · bớt key doanh thu (như epcUsd, unpaidUsd)     → §(0-b) requiredMaskKeys ĐỎ
//   · thêm key chi phí thừa (như feesTotalUsd, netCost) → §(0-b) forbiddenInMask ĐỎ
//                                                        · §2 count === 10 ĐỎ
const requiredMaskKeys = [
  'commAccrualUsd', 'commCashUsd',
  'epcUsd',
  'marginPerClickAccrualUsd', 'marginPerClickCashUsd',
  'roiAccrual', 'roiCash',
  'accrualPLUsd', 'cashPLUsd',
  'unpaidUsd',
];
for (const k of requiredMaskKeys) {
  const re = new RegExp(`['"]${k}['"]`);
  assert(re.test(maskSrc), `mask.ts STAFF_MASKED_KEYS chứa '${k}'`);
}
// 🟥 STAFF_MASKED_KEYS KHÔNG được chứa các khoá chi phí — check whitelist ngược.
// Sau vòng SỬA 11/08 thêm cả feesTotalUsd + adjustmentTotalUsd để bảo vệ khỏi
// tái phát ca "TÔI đưa nhầm 2 cấu phần chi phí vào mask ở vòng trước".
const forbiddenInMask = [
  // HF-1 D208 · rename totalAdsUsd → netCostOfferUsd (grain per-offer).
  'netCostOfferUsd', 'totalPayUsd', 'netCostUsd',
  'feesTotalUsd', 'adjustmentTotalUsd',
  'clicks', 'impressions',
];
for (const k of forbiddenInMask) {
  const idx = maskSrc.indexOf(`STAFF_MASKED_KEYS`);
  const arr = maskSrc.slice(idx, maskSrc.indexOf(']', idx));
  assert(!arr.includes(`'${k}'`), `mask.ts STAFF_MASKED_KEYS KHÔNG chứa '${k}' (nhóm chi phí — STAFF được xem)`);
}

// (0-c) fetch-data.ts cockpit gọi maskPayload trước khi trả assemble.
assert(/return\s+maskPayload\s*\(\s*payload\s*\)/.test(cockpitFetchSrc),
  'fetch-data.ts cockpit gọi maskPayload(payload) trước khi return');
assert(/resolveActiveWorkspace\s*\(\s*session\s*\)/.test(cockpitFetchSrc),
  'fetch-data.ts cockpit dùng resolveActiveWorkspace(session) (PLAN §2 mục 8)');
// 🟥 Check GỌI readWorkspaceCookie( — không phải chuỗi trong comment. Bản
// cũ regex /readWorkspaceCookie/ bắt cả câu giải thích 'không readWorkspaceCookie()'
// ⇒ giấy chứng nhận giả kiểu R10.
function stripLineComments(src) {
  return src.split('\n').map((line) => {
    const i = line.indexOf('//');
    return i >= 0 ? line.slice(0, i) : line;
  }).join('\n');
}
assert(!/readWorkspaceCookie\s*\(/.test(stripLineComments(cockpitFetchSrc)),
  'fetch-data.ts cockpit KHÔNG GỌI readWorkspaceCookie() thô (comment nhắc tới thì OK)');

// (0-d) Cache key gồm đủ 7 thành phần (PLAN §4-PhaseC bước 14).
const cacheKeyMatch = cockpitFetchSrc.match(/function buildCacheKey[\s\S]*?return\s*\[([\s\S]*?)\]/);
assert(!!cacheKeyMatch, 'fetch-data.ts cockpit có function buildCacheKey');
if (cacheKeyMatch) {
  const cacheKeyBody = cacheKeyMatch[1];
  // IA/N0 (2026-08-12): cache dim renamed projectId → offerId (payload field
  // rename + prefix bump c2→c3). Prefix `p` giữ vì URL contract `?p=` giữ nguyên.
  const dims = ['offerId', 'refId', 'timeframe', 'role', 'moneyVisible', 'workspace', 'viewMode'];
  const marks = {
    offerId: /`p\$/,
    refId: /`r\$/,
    timeframe: /timeframeCacheKey/,
    role: /`role\$/,
    moneyVisible: /`mv\$/,
    workspace: /`w\$/,
    viewMode: /`vm\$/,
  };
  for (const d of dims) {
    assert(marks[d].test(cacheKeyBody), `cache key có chiều '${d}'`);
  }
}

// (0-e) §HF-2 · fetch-data.ts KHÔNG còn cluster γ (r.totalAdsUsd / r.adsSpendAccrualUsd)
// trong đường tính Top Projects. Kiểm sentinel âm cho phép comment.
assert(!/totalPayUsd\s*:\s*r\.totalAdsUsd/.test(dashFetchSrc),
  '(0-e) 0 lần `totalPayUsd: r.totalAdsUsd` (bước 11 · xấp xỉ xoá)');
assert(!/no per-ref pay decomposition available yet/.test(dashFetchSrc),
  '(0-e) 0 lần comment "no per-ref pay decomposition available yet"');

// ─── (0-f) §HF-2 · queryTopProjects V2 dùng helper buildRow tính roi1/pnl ─
//     một lần cho cả DETAIL_REF + AGGREGATE_DOMAIN. Mẫu số là netCostPeriodUsd
//     (kỳ sao kê · D232/D235), cùng trục kỳ với commAccrual — không còn chéo
//     hệ γ per-ngày. Rewrite guard neo bất biến hành vi mới.
const topProjFnRe = /async function queryTopProjects[\s\S]+?^}\s*$/m;
const topProjFn = dashFetchSrc.match(topProjFnRe);
assert(!!topProjFn, '(0-f) trích được block async function queryTopProjects');
if (topProjFn) {
  const block = topProjFn[0];
  // Bất biến CÙNG HỆ: roi1 = commAccrual / netCostPeriodUsd · pnl = commAccrual − netCostPeriodUsd
  assert(/commAccrual\s*\/\s*netCostPeriodUsd/.test(block),
    '(0-f) buildRow có `commAccrual / netCostPeriodUsd` (D232 · cùng trục kỳ)');
  assert(/commAccrual\s*-\s*netCostPeriodUsd/.test(block),
    '(0-f) buildRow có `commAccrual - netCostPeriodUsd` (pnl trục kỳ)');
  // Sentinel âm CHÉO HỆ cũ: γ · d.ads · payForRef · pay (mẫu số cash cho tử accrual).
  assert(!/roi1\s*\(\s*[\w.]+\s*,\s*(?:payForRef|pay|gammaAds|r\.adsSpendAccrualUsd|d\.adsSpendAccrualUsd)\s*\)/.test(block),
    '(0-f) 0 lần roi1(<tử>, payForRef|pay|γ) (chéo hệ · HF-1 legacy)');
  assert(!/pnlUsd\s*:\s*[\w.]+\s*-\s*(?:payForRef|pay|gammaAds|r\.adsSpendAccrualUsd|d\.adsSpendAccrualUsd)\b/.test(block),
    '(0-f) 0 lần pnlUsd: <tử> - payForRef|pay|γ (chéo hệ · HF-1 legacy)');
  // Bất biến TÊN mới trên TopProjectRow: totalPayPeriodUsd · netCostPeriodUsd.
  assert(/totalPayPeriodUsd/.test(block),
    '(0-f) queryTopProjects có `totalPayPeriodUsd` (D227 · rename từ totalPayUsd)');
  assert(/netCostPeriodUsd/.test(block),
    '(0-f) queryTopProjects có `netCostPeriodUsd` (D208 · rename từ adsSpendAccrualUsd)');
}

// ─── (0-g) §HF-2 · payAccounts chạm trần vẫn phải cảnh báo (D211) ─────
// §HF-3 (28/08) · vế warn ĐÓNG qua nhà chung `takeWithWarn` (query/take-with-warn.ts)
// — trước HF-3 warn viết inline `payAccounts.length === PAY_ACCOUNTS_TAKE`, HF-3
// dời cùng khuôn `takeWithWarn('queryTopProjects.payAccounts', CAP_ACCOUNTS, …)`
// (D211 vế warn giữ hiệu lực, nguồn đóng chuyển). Guard neo cả hai khuôn hợp lệ.
const HAS_INLINE_TAKE_GUARD = /payAccounts\.length\s*===\s*PAY_ACCOUNTS_TAKE/.test(dashFetchSrc);
const HAS_TAKE_WITH_WARN    = /takeWithWarn<[^>]+>\(\s*['"]queryTopProjects\.payAccounts['"]/.test(dashFetchSrc);
assert(HAS_INLINE_TAKE_GUARD || HAS_TAKE_WITH_WARN,
  '(0-g) có guard chạm trần cho payAccounts — inline PAY_ACCOUNTS_TAKE HOẶC takeWithWarn wrap (D211 · không thiếu âm thầm)');
const HAS_INLINE_WARN = /console\.warn\([\s\S]*?queryTopProjects[\s\S]*?PAY_ACCOUNTS_TAKE/.test(dashFetchSrc);
const HAS_TWW_IMPORT  = /takeWithWarn/.test(dashFetchSrc) && /from\s+['"]\.\.\/query\/take-with-warn['"]/.test(dashFetchSrc);
assert(HAS_INLINE_WARN || HAS_TWW_IMPORT,
  '(0-g) có console.warn khi chạm trần — inline HOẶC dùng takeWithWarn (D211)');

// ─── (0-h) §HF-2 · giữ bất đối xứng khoá ws (D228) · offers select có ws ──
// offers select cần workspaceId (D228 · byRef tách theo ws).
assert(/affiliateOffer\.findMany[\s\S]*?select:\s*\{[\s\S]*?workspaceId:\s*true/.test(dashFetchSrc),
  '(0-h) offers select có workspaceId (D228 · byRef ws-scoped)');
// byRef key gồm ws (D228 · chống cross-tenant leak).
assert(/`\$\{[^`]*wsKey|workspaceId[^`]*\?\$\{[^`]*(?:landingDomain|dom)/.test(dashFetchSrc) ||
       /`\$\{r\.workspaceId\s*\?\?\s*0\}\?\$\{r\.landingDomain\}\?\$\{r\.refCode\}`/.test(dashFetchSrc),
  '(0-h) byRef key gồm workspaceId (D228 · chống cross-tenant leak)');

// ═══════════════════════════════════════════════════════════════════════════
// §1 · FORMULAS — dump VND + KRW (BILLING_CANON §2)
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §1 · công thức đối chiếu 2 dump thật (BILLING_CANON §2)');

// ─── §1-VND · CID 7007082921 · 2026-05 · trả trước ─────────────────────────
// starting -258 · spend 459,680.65 · adj -0.65 · fees 37,037 · pay -500,000
// → netCost = 459,680.65 + 0 + (-0.65) + 37,037 = 496,717.00 ✅ (CANON §2 dump #1)
// → endingBalance tính = -258 + 496,717 - 500,000 = -3,541 (paymentsTotal ÂM gốc)
{
  const money = {
    spendTotalUsd: 459_680.65,
    otherCostUsd: 0,
    adjustmentTotalUsd: -0.65,
    feesTotalUsd: 37_037,
    // 🟥 CANON §3: paymentsTotalUsd đã CHUẨN HOÁ dương ở sync-upsert.
    paymentsTotalUsd: 500_000,
    unpaidUsd: 0, // -3,541 < 0 ⇒ còn dư ⇒ max(0, -3,541) = 0 theo cách A
  };
  close(netCost(money), 496_717.00, 0.01, '§1.VND netCost = 496,717 (spend + otherCost + adj + fees)');
  // K8a · D31 (Jason chốt 14/08 · L19) — Total Ads ≡ NetCost. Hợp nhất 1 số,
  // 1 nguồn (Google billing details). Fees + adjustment bỏ khỏi bề mặt nhưng
  // vẫn trong phép cộng ⇒ Total Ads = 496,717 (không còn 459,680.65 spend+other).
  // HF-1 D210: gọi thẳng netCost (alias `totalAds` đã xoá).
  close(netCost(money), 496_717.00, 0.01, '§1.VND Total Ads ≡ NetCost (D31 · HF-1 D210) = 496,717');
  close(totalPay(money), 500_000, 0.01, '§1.VND Total Pay = |paymentsTotal| (đã dương)');
  eq(unpaid(money), 0, '§1.VND Nợ chưa trả = 0 (còn dư)');
}

// ─── §1-KRW · CID 8313974796 · 2026-06 · ngưỡng (postpay) ──────────────────
// starting 0 · spend 100,364 · fees 19,007 (VAT+FR+DST) · pay -15,000
// → netCost = 100,364 + 0 + 0 + 19,007 = 119,371 ✅
// → endingBalance = 0 + 119,371 - 15,000 = 104,371 (đang NỢ 104,371 ₩)
{
  const money = {
    spendTotalUsd: 100_364,
    otherCostUsd: 0,
    adjustmentTotalUsd: 0,
    feesTotalUsd: 19_007,
    paymentsTotalUsd: 15_000,
    unpaidUsd: 104_371, // max(0, 104,371) = 104,371 ⇒ ĐANG NỢ (CANON §4b cách A)
  };
  close(netCost(money), 119_371, 0.01, '§1.KRW netCost = 119,371 (postpay ngưỡng)');
  close(totalPay(money), 15_000, 0.01, '§1.KRW Total Pay = |paymentsTotal|');
  eq(unpaid(money), 104_371, '§1.KRW Nợ chưa trả = 104,371 (postpay đang nợ)');
}

// ─── §1-EPC · Clicks=0 → null (KHÔNG 0, KHÔNG Infinity) ──────────────────
{
  const comm = { commAccrualUsd: 1000, commCashUsd: 500 };
  eq(epc(comm, { clicks: 0 }), null, '§1.EPC Clicks=0 → null');
  close(epc(comm, { clicks: 200 }), 5.0, 0.001, '§1.EPC 1000/200 = 5.00');
}

// ─── §1-BIÊN · Biên/click × 2 (accrual + cash) ────────────────────────────
{
  const comm = { commAccrualUsd: 1000, commCashUsd: 300 };
  const money = {
    spendTotalUsd: 800, otherCostUsd: 0, adjustmentTotalUsd: 0,
    feesTotalUsd: 0, paymentsTotalUsd: 400, unpaidUsd: 0,
  };
  const ops = { clicks: 200, impressions: 5000 };
  // Biên/click phát sinh = (1000 - 800) / 200 = 1.0
  close(marginPerClickAccrual(comm, money, ops), 1.0, 0.001,
    '§1.BIÊN.ACC (comm 1000 - ads 800) / clicks 200 = 1.00');
  // Biên/click tiền mặt = (300 - 400) / 200 = -0.5 (âm — chưa nhận đủ để bù pay)
  close(marginPerClickCash(comm, money, ops), -0.5, 0.001,
    '§1.BIÊN.CASH (commCash 300 - pay 400) / clicks 200 = -0.50');
  // Clicks=0 → null
  eq(marginPerClickAccrual(comm, money, { clicks: 0 }), null,
    '§1.BIÊN.ACC Clicks=0 → null (không đủ dữ liệu)');
}

// ─── §1-ROI × 2 (accrual · cash · guard CANON §5 chống chéo hệ) ───────────
{
  // ROI dồn tích = 1000 / netCost 500 = 2.0
  const money = {
    spendTotalUsd: 400, otherCostUsd: 0, adjustmentTotalUsd: 0,
    feesTotalUsd: 100, paymentsTotalUsd: 200, unpaidUsd: 300,
  };
  const comm = { commAccrualUsd: 1000, commCashUsd: 100 };
  close(roiAccrual(comm, money), 2.0, 0.001,
    '§1.ROI.ACC = commAccrual 1000 / netCost 500 = 2.00');
  close(roiCash(comm, money), 0.5, 0.001,
    '§1.ROI.CASH = commCash 100 / pay 200 = 0.50');
  // netCost ≤ 0 → null
  const zeroMoney = {
    spendTotalUsd: 0, otherCostUsd: 0, adjustmentTotalUsd: 0,
    feesTotalUsd: 0, paymentsTotalUsd: 0, unpaidUsd: 0,
  };
  eq(roiAccrual(comm, zeroMoney), null, '§1.ROI.ACC netCost=0 → null');
  eq(roiCash(comm, zeroMoney), null, '§1.ROI.CASH pay=0 → null');
}

// ─── §1-P&L · dùng để chia tiền (N4) · Cash P&L + có nợ = KHÔNG lãi thật ──
{
  const money = {
    spendTotalUsd: 100, otherCostUsd: 0, adjustmentTotalUsd: 0,
    feesTotalUsd: 20, paymentsTotalUsd: 60, unpaidUsd: 60, // trick ngưỡng: chưa trả hết
  };
  const comm = { commAccrualUsd: 200, commCashUsd: 100 };
  const exp = { gatewayFeeUsd: 10, opCostUsd: 5 };
  // Accrual P&L = 200 - netCost 120 - 10 - 5 = 65
  close(accrualPL(comm, money, exp), 65, 0.001,
    '§1.PL.ACC = commAccrual 200 - netCost 120 - gwFee 10 - opCost 5 = 65');
  // Cash P&L   = 100 - pay 60 - 10 - 5 = 25 (DƯƠNG dù còn nợ 60 — bản chất trick ngưỡng)
  close(cashPL(comm, money, exp), 25, 0.001,
    '§1.PL.CASH = commCash 100 - pay 60 - gwFee 10 - opCost 5 = 25 (DƯƠNG dù còn nợ)');
}

// ─── §1-CANON §5 chéo hệ · Comm kỳ / Total Pay ─────────────────────────────
// Kiểm chứng KRW dump: `Comm kỳ / Total Pay` phóng đại vô nghĩa vs ROI accrual.
// Không test hàm nào tính chéo hệ — chính đây là điểm: KHÔNG có hàm nào tên
// `roiCross` hay tương tự trong formulas. Guard: cấm ai đó ship hàm mới.
{
  assert(!/roiCross|roiCrossHedge|crossRoi/i.test(formulasSrc),
    '§1.CANON5 formulas.mjs KHÔNG có hàm chéo hệ (roiCross/…) — CANON §5 cấm');
}

// ═══════════════════════════════════════════════════════════════════════════
// §2 · MASK — 2 case (LEADER giữ nguyên · STAFF null cả nhóm suy diễn)
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §2 · mask STAFF (2 case đối xứng)');

// Import mask function bằng regex-mirror. Vì mask.ts là TS thuần, tests không
// import trực tiếp được. Ta mirror LOGIC MASK BẰNG DANH SÁCH KEYS thật đọc
// từ mask.ts (§0 đã ghim keys).
const memberMaskedKeysMatch = maskSrc.match(/STAFF_MASKED_KEYS\s*=\s*\[([\s\S]*?)\]/);
const memberMaskedKeys = memberMaskedKeysMatch
  ? [...memberMaskedKeysMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
  : [];
assert(memberMaskedKeys.length === 10,
  `§2 mask.ts có ĐÚNG 10 khoá MASK (đọc thật) — thấy ${memberMaskedKeys.length}: ${memberMaskedKeys.join(',')}`);

function maskMoneyRowMirror(row, moneyVisible) {
  if (moneyVisible) return row;
  const out = { ...row };
  for (const k of memberMaskedKeys) out[k] = null;
  return out;
}

// (2-a) LEADER (moneyVisible=true) → nguyên payload
// HF-1 D208: fixture field rename totalAdsUsd → netCostOfferUsd (grain per-offer).
// Nhãn UI vẫn "Total Ads" (GLOSSARY §1 v2).
{
  const row = {
    netCostOfferUsd: 100, totalPayUsd: 60, netCostUsd: 120, clicks: 200, impressions: 5000,
    ctr: 4.0, cpcAdsUsd: 0.5, cpcPayUsd: 0.3,
    commAccrualUsd: 300, commCashUsd: 150, epcUsd: 1.5,
    marginPerClickAccrualUsd: 1.0, marginPerClickCashUsd: 0.45,
    roiAccrual: 2.5, roiCash: 2.5,
    accrualPLUsd: 180, cashPLUsd: 90, unpaidUsd: 60,
  };
  const out = maskMoneyRowMirror(row, true);
  eq(out.commAccrualUsd, 300, '§2.LEADER commAccrual giữ 300 (moneyVisible=true)');
  eq(out.epcUsd, 1.5, '§2.LEADER EPC giữ 1.5');
  eq(out.netCostOfferUsd, 100, '§2.LEADER netCostOfferUsd (nhãn Total Ads) giữ 100');
}

// (2-b) STAFF (moneyVisible=false) → null cả nhóm suy diễn, giữ chi phí
{
  const row = {
    netCostOfferUsd: 100, totalPayUsd: 60, netCostUsd: 120, clicks: 200, impressions: 5000,
    ctr: 4.0, cpcAdsUsd: 0.5, cpcPayUsd: 0.3,
    commAccrualUsd: 300, commCashUsd: 150, epcUsd: 1.5,
    marginPerClickAccrualUsd: 1.0, marginPerClickCashUsd: 0.45,
    roiAccrual: 2.5, roiCash: 2.5,
    accrualPLUsd: 180, cashPLUsd: 90, unpaidUsd: 60,
  };
  const out = maskMoneyRowMirror(row, false);
  eq(out.commAccrualUsd, null, '§2.STAFF commAccrual = null (mask)');
  eq(out.commCashUsd, null, '§2.STAFF commCash = null (mask)');
  eq(out.epcUsd, null, '§2.STAFF EPC = null (mask · L-2c)');
  eq(out.marginPerClickAccrualUsd, null, '§2.STAFF biên/click accrual = null');
  eq(out.marginPerClickCashUsd, null, '§2.STAFF biên/click cash = null');
  eq(out.roiAccrual, null, '§2.STAFF ROI accrual = null');
  eq(out.roiCash, null, '§2.STAFF ROI cash = null');
  eq(out.accrualPLUsd, null, '§2.STAFF accrual P&L = null');
  eq(out.cashPLUsd, null, '§2.STAFF cash P&L = null');
  eq(out.unpaidUsd, null, '§2.STAFF nợ = null');
  // Chi phí giữ nguyên (STAFF được xem)
  eq(out.netCostOfferUsd, 100, '§2.STAFF Total Ads (netCostOfferUsd) giữ 100 (chi phí — mọi vai trò xem)');
  eq(out.totalPayUsd, 60, '§2.STAFF Total Pay giữ 60');
  eq(out.netCostUsd, 120, '§2.STAFF netCost giữ 120');
  eq(out.clicks, 200, '§2.STAFF clicks giữ 200');
  eq(out.ctr, 4.0, '§2.STAFF CTR giữ 4.0');
  eq(out.cpcAdsUsd, 0.5, '§2.STAFF CPC(Ads) giữ 0.5');
  eq(out.cpcPayUsd, 0.3, '§2.STAFF CPC(Pay) giữ 0.3');
}

// ═══════════════════════════════════════════════════════════════════════════
// §3 · RÒ SUY DIỄN — từ payload STAFF, KHÔNG tái tạo được commAccrual
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §3 · rò suy diễn · brute-force mọi phép ±×÷ trên payload MEMBER');

// Ground truth: real commission. Payload MEMBER thấy được: totalAds, totalPay,
// netCost, clicks, impressions, ctr, cpcAdsUsd, cpcPayUsd. Tất cả các số khác
// (comm/EPC/ROI/biên/P&L/nợ) đã null. Test: TẤT CẢ tổ hợp 2-số bằng phép
// ±×÷ giữa các trường visible KHÔNG cho ra commAccrualUsd với sai số ≤ 0.01.
{
  // Chọn số THẬT: comm ẩn = 787.5432. Payload build backward từ money+ops:
  const REAL_COMM = 787.5432;
  const money = {
    spendTotalUsd: 800, otherCostUsd: 0, adjustmentTotalUsd: 0,
    feesTotalUsd: 0, paymentsTotalUsd: 400, unpaidUsd: 0,
  };
  const ops = { clicks: 200, impressions: 5000 };
  // Server tính rồi mask. HF-1 D210: gọi thẳng netCost (alias xoá).
  const visible = {
    netCostOfferUsd: netCost(money),                  // 800 (HF-1 D208 · nhãn UI "Total Ads")
    totalPayUsd: totalPay(money),                    // 400
    netCostUsd: netCost(money),                       // 800
    clicks: ops.clicks,                                // 200
    impressions: ops.impressions,                      // 5000
    ctr: (ops.clicks / ops.impressions) * 100,        // 4.0
    cpcAdsUsd: netCost(money) / ops.clicks,           // 4.0 (HF-1 D210)
    cpcPayUsd: totalPay(money) / ops.clicks,          // 2.0
  };
  const fields = Object.keys(visible);
  const values = fields.map((k) => visible[k]);

  // Brute-force: mọi cặp (i,j) với 4 phép, kể cả unary. Nếu bất kỳ cách nào ra
  // REAL_COMM ±0.01 thì rò. Chấp nhận thời gian O(n²·4) — n=8.
  let leakFound = null;
  const EPS = 0.01;
  const ops4 = [
    ['+', (a, b) => a + b],
    ['-', (a, b) => a - b],
    ['*', (a, b) => a * b],
    ['/', (a, b) => (b === 0 ? null : a / b)],
  ];
  for (let i = 0; i < values.length; i++) {
    for (let j = 0; j < values.length; j++) {
      for (const [sym, fn] of ops4) {
        const r = fn(values[i], values[j]);
        if (r == null || !Number.isFinite(r)) continue;
        if (Math.abs(r - REAL_COMM) <= EPS) {
          leakFound = `${fields[i]}(${values[i]}) ${sym} ${fields[j]}(${values[j]}) = ${r}`;
          break;
        }
      }
      if (leakFound) break;
    }
    if (leakFound) break;
  }
  assert(leakFound == null,
    `§3.RÒ 2-số: KHÔNG tái tạo REAL_COMM ${REAL_COMM} từ payload STAFF${leakFound ? ' — LỘ QUA: ' + leakFound : ''}`);

  // 3-số: ((a op b) op c). Chỉ chạy với payload trên — mở rộng brute-force.
  let leak3 = null;
  outer3: for (let i = 0; i < values.length; i++) {
    for (let j = 0; j < values.length; j++) {
      for (const [_, f1] of ops4) {
        const inter = f1(values[i], values[j]);
        if (inter == null || !Number.isFinite(inter)) continue;
        for (let k = 0; k < values.length; k++) {
          for (const [__, f2] of ops4) {
            const r = f2(inter, values[k]);
            if (r == null || !Number.isFinite(r)) continue;
            if (Math.abs(r - REAL_COMM) <= EPS) {
              leak3 = `[${fields[i]} · ${fields[j]}] · ${fields[k]} = ${r}`;
              break outer3;
            }
          }
        }
      }
    }
  }
  assert(leak3 == null,
    `§3.RÒ 3-số: KHÔNG tái tạo REAL_COMM ${REAL_COMM} qua 2 phép nối tiếp${leak3 ? ' — LỘ: ' + leak3 : ''}`);
}

// ═══════════════════════════════════════════════════════════════════════════
// §4 · GUARD INV-1 — SQL shape + payload structure
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §4 · INV-1 guard · SQL shape + cờ trong payload');

// (4-a) SQL guard tồn tại + đúng chiều so sánh (derivedRefCode <> refCode)
assert(/c\."derivedRefCode"\s+IS\s+NOT\s+NULL/i.test(cockpitFetchSrc),
  '§4 SQL guard lọc c.derivedRefCode IS NOT NULL (không so trên NULL — bẫy 3-value logic SQL)');
assert(/c\."derivedRefCode"\s*<>\s*ao\."refCode"/.test(cockpitFetchSrc),
  '§4 SQL guard so sánh derivedRefCode <> ao.refCode (đúng DATA_CONTRACT §1)');

// (4-b) Payload có field inv1 với 4 khoá đầy đủ.
assert(/inv1\s*:\s*CockpitInv1Flag/.test(readFileSync(join(SRC, 'lib', 'cockpit', 'types.ts'), 'utf8')),
  '§4 types.ts CockpitPayload có inv1: CockpitInv1Flag');
const typesSrc = readFileSync(join(SRC, 'lib', 'cockpit', 'types.ts'), 'utf8');
for (const k of ['violated', 'violatingCids', 'unresolvedCids', 'unresolvedUsd']) {
  assert(new RegExp(`${k}\\s*:`).test(typesSrc), `§4 CockpitInv1Flag có khoá '${k}'`);
}

// (4-c) Simulate guard call — dùng data giả:
// Ca 1: cả 2 CID cùng ref, guard xanh
// Ca 2: 1 CID có campaign chạy ref khác, guard đỏ
{
  // Mirror shape trả về của SQL guard
  function evalGuardMock(campaigns, accounts) {
    const accById = new Map(accounts.map((a) => [a.id, a]));
    const violators = new Set();
    for (const c of campaigns) {
      if (c.derivedRefCode == null) continue;
      const a = accById.get(c.accountId);
      if (!a || a.affiliateOffer == null) continue;
      if (c.derivedRefCode !== a.affiliateOffer.refCode) {
        violators.add(a.cid);
      }
    }
    return Array.from(violators);
  }
  const acc1 = { id: 1, cid: '111', affiliateOffer: { refCode: 'floridaagent' } };
  const acc2 = { id: 2, cid: '222', affiliateOffer: { refCode: 'don' } };
  // Ca xanh
  eq(evalGuardMock(
    [{ accountId: 1, derivedRefCode: 'floridaagent' }, { accountId: 2, derivedRefCode: 'don' }],
    [acc1, acc2],
  ).length, 0, '§4 guard SILENT khi mọi campaign khớp ref của CID chứa');
  // Ca đỏ — CID 111 chạy campaign ref 'don' (ref khác)
  const violators = evalGuardMock(
    [{ accountId: 1, derivedRefCode: 'don' }, { accountId: 2, derivedRefCode: 'don' }],
    [acc1, acc2],
  );
  eq(violators.length, 1, '§4 guard KÊU khi có campaign chạy ref khác CID (INV-1 vi phạm)');
  eq(violators[0], '111', '§4 guard chỉ đúng CID vi phạm');
}

// ═══════════════════════════════════════════════════════════════════════════
// §5 · DOMAIN-NORMALIZE — 1 nguồn duy nhất + cases
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §5 · domain-normalize · 1 nguồn (bước 14b) + 10 case');

// Đối chiếu 3 form: bare domain / URL đầy đủ / URL có www + path
const cases = [
  ['SciSpace.com', 'scispace.com', 'bare domain lowercase'],
  ['www.everbee.io', 'everbee.io', 'strip www'],
  ['https://www.arcads.ai/foo?bar=1', 'arcads.ai', 'URL đầy đủ + strip path/query/www'],
  ['https://arcads.ai', 'arcads.ai', 'URL proto only'],
  ['example.com:8080', 'example.com', 'strip port'],
  ['user:pass@example.com/x', 'example.com', 'strip credentials + path'],
  [null, null, 'null → null'],
  [undefined, null, 'undefined → null'],
  ['', null, 'empty → null'],
  ['  ', null, 'whitespace only → null'],
  // K7e (D113c) — Sheets copy URL kèm directional isolate chars U+2066/U+2069.
  ['⁦https://scispace.com⁩', 'scispace.com', 'strip U+2066/U+2069 (Sheets copy)'],
  ['⁦https://www.watt-cycle.com/a?b=1⁩', 'watt-cycle.com', 'strip directional isolate + URL đầy đủ'],
];
for (const [input, want, label] of cases) {
  eq(normalizeDomain(input), want, `§5 normalizeDomain('${input}') → '${want}' · ${label}`);
}

console.log(`\n→ cockpit-c-formulas-mask.test: ${pass} pass, ${fail} fail`);
