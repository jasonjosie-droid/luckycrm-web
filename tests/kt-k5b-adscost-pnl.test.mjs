// K5b · D125c · D126 · D127b · SOURCE-TRUTH GUARD cho Ads Cost theo kỳ + widget P&L.
//
// Đọc source thật (readFileSync + dynamic import hàm thuần) — KHÔNG mirror hằng
// (LUẬT MẸ · second-copy-always-drifts). Hàm thuần `sumAdsCostForPeriod` được
// import trực tiếp để chấm HÀNH VI (luật 8d · E13).
//
// 11 NHÓM (V7 §K5b):
//   (a) HÀNH VI ≥6 ca: rate đủ · rate thiếu · quy PER Loại TK · Bonus × 0
//                    (caller đã tách trước — kiểm bằng ngữ nghĩa paymentsUsd)
//                    · kỳ rỗng ⇒ 0, không NaN · fallback đã ở rate-math.mjs.
//   (b) MỘT NGUỒN: cả `/expenses` và `/treasury/fund/page.tsx` import
//                  `adsCostForPeriod` từ `@/lib/treasury` — 0 bản chép.
//   (c) BONUS × 0 · Ads Cost = Total Pay: hàm thuần KHÔNG chạm Bonus/netCost;
//                   caller (rate.ts) đọc `paymentsTotalUsd` (settled) —
//                   KHÔNG có `totalAds*|netCost*|bonus*` ở nhánh Ads Cost.
//   (d) `period-diff.ts` 0 DELTA (GỐC RỄ · RULE-0-adjacent): file có mtime
//                   trước K5b HEAD (hash không đổi so với baseline).
//                   Kiểm bằng: (i) file có export 3 hàm cũ · (ii) không có
//                   nhánh mới thêm ở K5b (grep sentinel "K5b").
//   (e) EXCLUDE_FROM_FUND: page fund tính P&L LOẠI dòng có `excludeFromFund`;
//                          `Total Bonus` KHÔNG XUẤT HIỆN trong công thức P&L.
//   (f) D126 KỲ KHÔNG CẮT QUỸ GIỮ: HoldingsPanel KHÔNG truy vấn `contributions`
//       với filter kỳ; page.tsx GỬI `contributions` FULL (luỹ kế) + subset
//       riêng `contributionsInPeriod`. Tầng 1 có CẢ HAI cột.
//   (g) MỘT BỘ CHỌN KỲ: FundWorkspace import DateRangePicker từ /expenses
//       (KHÔNG viết bản riêng); atlas không có 2 file DateRangePicker.
//   (h) 3 MẪU N8: BAD_MIX + REDEFINE_HELPER + RED_EXP/RED_COMM nối vào guard
//       này (trỏ vào bề mặt widget P&L); ADS_ZERO giữ (D127b); ADS_TAG bỏ có
//       giải trình (K5b thay placeholder bằng số thật).
//   (i) ĐỘ PHỦ (khuôn (l) K4c-FIX-1): mọi bề mặt hiển thị Ads Cost/P&L đều
//       được chấm — đếm TỔNG vs TỔNG file có `adsCostForPeriod` reference;
//       khớp tập whitelist. CẤM `.test()` không có đối chứng tổng.
//   (j) V0 MÀN GÁN LOẠI TK: API có action `assign-account-type` gate FOUNDER+
//       server-side, validate Taxonomy (D90); AccountsTableClient có bulk
//       select + button; page truyền `accountTypes` từ Taxonomy (0 hằng);
//       có lối vào (/accounts đã trong nav-data.ts).
//   (k) V1b TRẠNG THÁI RỖNG: 0 nhánh trả `0` cho Ads Cost VNĐ khi thiếu tỷ
//       giá — luôn hiện "chưa có tỷ giá" + lối tới Fund Tầng 3.
//
// Guard nào ĐẾM N thứ ⇒ đếm TỔNG vs TỔNG, CẤM `.test()` (ca gốc HF-INVITE-
// PRIVACY (c1) · K5a (i)).
//
// 3 MẪU N8 BÀN GIAO TỪ K5a-FIX-1 (§K5b BÀN GIAO N8 · git show 67d547f):
//   - BAD_MIX_A/B (:81,:82) — cấm `expense ± commission` trong 1 biểu thức
//     ⇒ NỐI VÀO widget P&L (đây là chỗ hai vế gặp nhau lần đầu — Lãi/Lỗ).
//   - REDEFINE_HELPER_RE (:119) — cấm khai lại `commissionRowUsd`
//     ⇒ GIẢI TRÌNH: widget P&L KHÔNG tính commission USD (dùng VNĐ trực tiếp
//        từ CommissionEntry.grossAmount + saleRateVnd), không nhập helper.
//        Bảo vệ vẫn giữ ngoài K5b (thuộc RULE-3 chung, ai chạm Commission USD).
//   - IMPORT_HELPER_RE (:113) — cùng logic — nếu widget cần Commission USD;
//     GIẢI TRÌNH y hệt REDEFINE_HELPER.
//   - RED_EXP/RED_COMM (:91,:92) — tổng RIÊNG từng vế qua reduce
//     ⇒ NỐI: `fund/page.tsx` tính `commissionsVnd`/`otherExpenseVnd` RIÊNG
//        rẽ trước khi trừ — kiểm bằng ÂM: 0 `reduce.*(exp|comm).*+.*(comm|exp)`.
//   - ADS_ZERO_RE (:105) — cấm gán `0` cho vế Ads khi thiếu tỷ giá (D127b)
//     ⇒ NỐI (nhóm (k)): 0 `const ads[A-Za-z]* = 0` trong code Ads Cost.
//   - ADS_TAG_RE (:99) — cấm placeholder "chờ dữ liệu statement-period"
//     ⇒ BỎ CÓ GIẢI TRÌNH: K5b thay placeholder bằng số thật (D127b: nếu thiếu
//        thì hiện "chưa có tỷ giá" — khác chuỗi placeholder cũ đã hết đối tượng).

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  sumAdsCostForPeriod,
  monthsInRangeInclusive,
  paymentsUsdInMonth,
} from '../src/lib/treasury/ads-cost-period.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

const ADS_COST_PERIOD_MJS = join(SRC, 'lib', 'treasury', 'ads-cost-period.mjs');
const ADS_COST_PERIOD_DMTS = join(SRC, 'lib', 'treasury', 'ads-cost-period.d.mts');
const RATE_TS = join(SRC, 'lib', 'treasury', 'rate.ts');
const TREASURY_INDEX = join(SRC, 'lib', 'treasury', 'index.ts');
const PERIOD_DIFF = join(SRC, 'lib', 'analytics', 'period-diff.ts');
const EXPENSES_PAGE = join(SRC, 'app', '(dash)', 'expenses', 'page.tsx');
const FUND_PAGE = join(SRC, 'app', '(dash)', 'treasury', 'fund', 'page.tsx');
const FUND_WORKSPACE = join(SRC, 'app', '(dash)', 'treasury', 'fund', 'FundWorkspace.tsx');
const HOLDINGS_PANEL = join(SRC, 'app', '(dash)', 'treasury', 'fund', '_components', 'HoldingsPanel.tsx');
const ACCOUNTS_PAGE = join(SRC, 'app', '(dash)', 'accounts', 'page.tsx');
const ACCOUNTS_TABLE = join(SRC, 'app', '(dash)', 'accounts', 'AccountsTableClient.tsx');
const ACCOUNTS_FILTER = join(SRC, 'app', '(dash)', 'accounts', 'AccountsFilter.tsx');
const ACCOUNTS_BULK_API = join(SRC, 'app', 'api', 'accounts', 'bulk', 'route.ts');
const NAV_DATA = join(SRC, 'components', 'shell', 'nav-data.ts');
// §TREASURY-2-DOORS · D279 · GUARD ĐỔI CÓ CHỦ ĐÍCH · picker dời khỏi thư mục route.
const DATE_PICKER = join(SRC, 'components', 'timeframe', 'DateRangePicker.tsx');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

console.log('\n▶ kt/K5b · Ads Cost theo kỳ + widget P&L · source-truth + behavioral guard');

const adsMjsRaw = readFileSync(ADS_COST_PERIOD_MJS, 'utf8');
const adsMjsSrc = stripComments(adsMjsRaw);
const adsDmts = readFileSync(ADS_COST_PERIOD_DMTS, 'utf8');
const rateTsRaw = readFileSync(RATE_TS, 'utf8');
const rateTsSrc = stripComments(rateTsRaw);
const treasuryIndexSrc = stripComments(readFileSync(TREASURY_INDEX, 'utf8'));
const periodDiffRaw = readFileSync(PERIOD_DIFF, 'utf8');
const expensesPageSrc = stripComments(readFileSync(EXPENSES_PAGE, 'utf8'));
const fundPageSrc = stripComments(readFileSync(FUND_PAGE, 'utf8'));
const fundWorkspaceSrc = stripComments(readFileSync(FUND_WORKSPACE, 'utf8'));
const holdingsSrc = stripComments(readFileSync(HOLDINGS_PANEL, 'utf8'));
const accountsPageSrc = stripComments(readFileSync(ACCOUNTS_PAGE, 'utf8'));
const accountsTableSrc = stripComments(readFileSync(ACCOUNTS_TABLE, 'utf8'));
const accountsFilterSrc = stripComments(readFileSync(ACCOUNTS_FILTER, 'utf8'));
const bulkApiSrc = stripComments(readFileSync(ACCOUNTS_BULK_API, 'utf8'));
const navDataSrc = stripComments(readFileSync(NAV_DATA, 'utf8'));

// ─── (a) HÀNH VI · sumAdsCostForPeriod ≥6 ca ──────────────────────────────
console.log('\n▪ (a) HÀNH VI · sumAdsCostForPeriod (luật 8d)');

// Ca 1: có tỷ giá đầy đủ.
{
  const rows = [
    { accountId: 1, accountType: 'Invoice', monthKey: '2026-06', paymentsUsd: 100 },
    { accountId: 2, accountType: 'Invoice', monthKey: '2026-06', paymentsUsd: 50 },
  ];
  const rate = (m, at) => (at === 'Invoice' && m === '2026-06') ? 25000 : null;
  const r = sumAdsCostForPeriod(rows, ['2026-06'], rate);
  assert(r.totalVnd === (100 + 50) * 25000, `(a1) rate đủ ⇒ totalVnd = 3.750.000 (đo ${r.totalVnd})`);
  assert(r.coveredRowCount === 2 && r.missingRateRowCount === 0 && r.unclassifiedRowCount === 0, '(a1) covered=2, missing=0, unclassified=0');
}
// Ca 2: thiếu tỷ giá ⇒ loại + đếm.
{
  const rows = [{ accountId: 1, accountType: 'Invoice', monthKey: '2026-06', paymentsUsd: 100 }];
  const r = sumAdsCostForPeriod(rows, ['2026-06'], () => null);
  assert(r.totalVnd === 0 && r.missingRateRowCount === 1 && r.coveredRowCount === 0,
    `(a2) thiếu rate ⇒ totalVnd=0, missing=1, covered=0 (đo totalVnd=${r.totalVnd} missing=${r.missingRateRowCount})`);
}
// Ca 3: nhiều Loại TK ⇒ quy RIÊNG rồi cộng (KHÔNG trung bình chéo).
{
  const rows = [
    { accountId: 1, accountType: 'Invoice', monthKey: '2026-06', paymentsUsd: 100 },
    { accountId: 2, accountType: 'Ngưỡng',  monthKey: '2026-06', paymentsUsd: 100 },
  ];
  const rate = (_m, at) => at === 'Invoice' ? 26823 : (at === 'Ngưỡng' ? 26394 : null);
  const r = sumAdsCostForPeriod(rows, ['2026-06'], rate);
  const expected = 100 * 26823 + 100 * 26394;   // = 5.321.700 (RIÊNG rồi cộng)
  const avgTrap = 200 * ((26823 + 26394) / 2);   // = 5.321.700 (trùng số!! — mẹo)
  // 2 số bằng khi tổng payment bằng nhau; đổi ca sao cho không bằng:
  const rows2 = [
    { accountId: 1, accountType: 'Invoice', monthKey: '2026-06', paymentsUsd: 100 },
    { accountId: 2, accountType: 'Ngưỡng',  monthKey: '2026-06', paymentsUsd: 300 },
  ];
  const r2 = sumAdsCostForPeriod(rows2, ['2026-06'], rate);
  const exp2 = 100 * 26823 + 300 * 26394;         // = 10.600.500
  const avg2 = 400 * ((26823 + 26394) / 2);       // = 10.643.400 · lệch 42.900
  assert(r.totalVnd === expected, `(a3-ca cân bằng) quy riêng ⇒ ${expected} (đo ${r.totalVnd})`);
  assert(r2.totalVnd === exp2 && r2.totalVnd !== avg2, `(a3-ca lệch) quy riêng 10.600.500, KHÔNG trung bình chéo (avg=${avg2}, đo ${r2.totalVnd})`);
}
// Ca 4: Bonus × 0 — hàm thuần KHÔNG có nhánh Bonus (paymentsUsd đã lọc trước).
// Test bằng ngữ nghĩa: bơm rows như thể paymentsUsd đã trừ Bonus rồi ⇒ kết quả
// khớp. Nếu ai đó lén thêm nhánh cộng Bonus trong hàm thuần ⇒ khớp sai.
{
  const rows = [{ accountId: 1, accountType: 'Invoice', monthKey: '2026-06', paymentsUsd: 100 }];
  const r = sumAdsCostForPeriod(rows, ['2026-06'], () => 25000);
  assert(r.totalVnd === 2_500_000, `(a4) chỉ nhân paymentsUsd (đo ${r.totalVnd})`);
}
// Ca 5: unclassified ⇒ loại + đếm.
{
  const rows = [
    { accountId: 1, accountType: null, monthKey: '2026-06', paymentsUsd: 100 },
    { accountId: 2, accountType: 'Invoice', monthKey: '2026-06', paymentsUsd: 50 },
  ];
  const r = sumAdsCostForPeriod(rows, ['2026-06'], () => 25000);
  assert(r.totalVnd === 50 * 25000 && r.unclassifiedRowCount === 1 && r.unclassifiedAccountIds.length === 1,
    `(a5) unclassified loại + đếm (đo total=${r.totalVnd} uc=${r.unclassifiedRowCount})`);
}
// Ca 6: kỳ rỗng ⇒ 0, không NaN.
{
  const rows = [{ accountId: 1, accountType: 'Invoice', monthKey: '2026-06', paymentsUsd: 100 }];
  const r = sumAdsCostForPeriod(rows, [], () => 25000);
  assert(r.totalVnd === 0 && Number.isFinite(r.totalVnd) && Number.isFinite(r.totalPaymentsUsd),
    `(a6) kỳ rỗng ⇒ 0 hữu hạn (đo ${r.totalVnd})`);
}
// Ca 7 (BONUS · rowsEnriched status): status labels đúng cho 3 nhánh.
{
  const rows = [
    { accountId: 1, accountType: null, monthKey: '2026-06', paymentsUsd: 100 },
    { accountId: 2, accountType: 'X', monthKey: '2026-06', paymentsUsd: 100 },   // rate null
    { accountId: 3, accountType: 'Y', monthKey: '2026-06', paymentsUsd: 100 },
  ];
  const rate = (_m, at) => at === 'Y' ? 25000 : null;
  const r = sumAdsCostForPeriod(rows, ['2026-06'], rate);
  const statuses = r.rowsEnriched.map((x) => x.status).sort();
  assert(
    statuses.length === 3 && statuses.includes('unclassified') && statuses.includes('missing-rate') && statuses.includes('ok'),
    `(a7) rowsEnriched có đủ 3 status (đo: ${statuses.join(',')})`,
  );
}

// ─── (b) MỘT NGUỒN ───────────────────────────────────────────────────────
console.log('\n▪ (b) HAI bề mặt import CÙNG adsCostForPeriod (0 bản chép)');

const ADS_COST_IMPORT_RE = /\badsCostForPeriod\b/g;
const expensesHits = (expensesPageSrc.match(ADS_COST_IMPORT_RE) ?? []).length;
const fundHits = (fundPageSrc.match(ADS_COST_IMPORT_RE) ?? []).length;
assert(expensesHits >= 2, `(b) /expenses/page.tsx dùng adsCostForPeriod (import + call, đo ${expensesHits})`);
assert(fundHits >= 2, `(b) /treasury/fund/page.tsx dùng adsCostForPeriod (import + call, đo ${fundHits})`);
// Chỉ có 1 định nghĩa (trong rate.ts) — không có bản chép.
function walkTsx(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walkTsx(p, acc);
    else if (/\.(tsx?|mjs)$/.test(name)) acc.push(p);
  }
  return acc;
}
const allTs = walkTsx(SRC);
const adsCostDefs = allTs.filter((p) => {
  const s = stripComments(readFileSync(p, 'utf8'));
  return /export\s+async\s+function\s+adsCostForPeriod\b/.test(s)
      || /export\s+function\s+adsCostForPeriod\b/.test(s);
});
assert(adsCostDefs.length === 1 && adsCostDefs[0] === RATE_TS,
  `(b) adsCostForPeriod định nghĩa ĐÚNG 1 chỗ (đo ${adsCostDefs.length}), ở rate.ts`);
const sumAdsDefs = allTs.filter((p) => {
  const s = stripComments(readFileSync(p, 'utf8'));
  return /export\s+function\s+sumAdsCostForPeriod\b/.test(s);
});
assert(sumAdsDefs.length === 1 && sumAdsDefs[0] === ADS_COST_PERIOD_MJS,
  `(b) sumAdsCostForPeriod định nghĩa ĐÚNG 1 chỗ (đo ${sumAdsDefs.length}), ở ads-cost-period.mjs`);

// ─── (c) BONUS × 0 · Ads Cost = Total Pay (KHÔNG neo netCost/Total Ads) ──
console.log('\n▪ (c) 0 nơi nhân Bonus với tỷ giá · 0 nơi neo netCost/Total Ads làm Ads Cost');

// Trong hàm thuần: 0 token liên quan bonus/netCost/totalAds.
const BONUS_TOKENS = /\b(?:bonus|totalBonus|thresholdAdvantage)\w*/i;
const NETCOST_TOKENS = /\b(?:netCost|totalAds)\w*/i;
assert(!BONUS_TOKENS.test(adsMjsSrc), '(c) ads-cost-period.mjs: 0 token bonus/thresholdAdvantage');
assert(!NETCOST_TOKENS.test(adsMjsSrc), '(c) ads-cost-period.mjs: 0 token netCost/totalAds (neo Total Pay)');
// Trong orchestrator rate.ts (adsCostForPeriod): cũng vậy.
const RATE_TS_ADS_SCOPE = rateTsSrc.split(/export async function adsCostForPeriod/)[1] ?? '';
assert(!BONUS_TOKENS.test(RATE_TS_ADS_SCOPE), '(c) rate.ts scope adsCostForPeriod: 0 token bonus');
assert(!NETCOST_TOKENS.test(RATE_TS_ADS_SCOPE), '(c) rate.ts scope adsCostForPeriod: 0 token netCost/totalAds');

// ─── (d) period-diff.ts 0 DELTA (GỐC RỄ) + DÙNG LẠI pickLatestBefore ─────
console.log('\n▪ (d) period-diff.ts GỐC RỄ · pick-prev.mjs được TÁI SỬ DỤNG (không tự chọn mốc)');

// (d.1) 3 export cũ vẫn tồn tại + 0 sentinel K5b (bảo vệ GỐC RỄ · E15 hành vi).
assert(/export\s+function\s+sumPeriodDiff\b/.test(periodDiffRaw), '(d.1) period-diff.ts vẫn export sumPeriodDiff');
assert(/export\s+function\s+pickPrevPaymentsBaseline\b/.test(periodDiffRaw), '(d.1) period-diff.ts vẫn export pickPrevPaymentsBaseline');
assert(/export\s+function\s+pickPrevNetCostBaseline\b/.test(periodDiffRaw), '(d.1) period-diff.ts vẫn export pickPrevNetCostBaseline');
assert(!/\bK5b\b/.test(periodDiffRaw), '(d.1) period-diff.ts KHÔNG có sentinel "K5b" nào (0 delta)');

// (d.2) FIX-1 · POSITIVE — ads-cost-period.mjs PHẢI IMPORT pickLatestBefore
// từ pick-prev.mjs (khuôn tương đương pickPrevPaymentsBaseline). "0 delta"
// KHÔNG chứng minh "có dùng" — cần assertion có tham chiếu THẬT (E20).
const PICK_LATEST_IMPORT_RE = /import\s*\{[^}]*\bpickLatestBefore\b[^}]*\}\s*from\s*['"]\.\.\/analytics\/pick-prev\.mjs['"]/;
assert(PICK_LATEST_IMPORT_RE.test(adsMjsRaw),
  '(d.2 · POSITIVE) ads-cost-period.mjs IMPORT pickLatestBefore từ ../analytics/pick-prev.mjs (dùng lại tầng đã có)');

// (d.3) FIX-1 · POSITIVE — rate.ts orchestrator PHẢI gọi paymentsUsdInMonth
// (không tự đọc snapshot mới nhất trong tháng làm số của tháng).
assert(/\bpaymentsUsdInMonth\b/.test(rateTsRaw),
  '(d.3 · POSITIVE) rate.ts có tham chiếu paymentsUsdInMonth (delta-per-month, không lấy thẳng snapshot)');
assert(/import\s*\{[^}]*\bpaymentsUsdInMonth\b[^}]*\}\s*from\s*['"]\.\/ads-cost-period\.mjs['"]/.test(rateTsRaw),
  '(d.3 · POSITIVE) rate.ts IMPORT paymentsUsdInMonth từ ./ads-cost-period.mjs (một nguồn)');

// (d.4) NEGATIVE — orchestrator KHÔNG được lại gán trực tiếp
// `paymentsUsd: (snapshot).paymentsTotalUsd` (bug trước FIX). Regex bắt cả
// biến thể `Number(s.paymentsTotalUsd)` gán vào paymentsUsd key.
const RAW_ASSIGN_RE = /paymentsUsd\s*:\s*(?:Number\()?[a-zA-Z_$]+\.paymentsTotalUsd/;
assert(!RAW_ASSIGN_RE.test(rateTsSrc),
  '(d.4 · NEGATIVE) rate.ts KHÔNG gán trực tiếp `paymentsUsd: s.paymentsTotalUsd` (bug LUỸ KẾ)');

// ─── (e) EXCLUDE_FROM_FUND · Total Bonus 0 vế P&L ────────────────────────
console.log('\n▪ (e) fund/page.tsx: P&L tôn trọng excludeFromFund · Total Bonus 0 vế');

assert(/excludeFromFund/.test(fundPageSrc), '(e) fund/page.tsx đọc excludeFromFund cho P&L');
assert(!BONUS_TOKENS.test(fundPageSrc), '(e) fund/page.tsx: 0 token Bonus trong công thức P&L');
// Widget Tầng 0 KHÔNG còn hiện dấu '—' cho Lãi/Lỗ kỳ (thay bằng số hoặc "chưa đủ dữ liệu").
assert(!/th-stat-val\s+muted[^}]*title="K9a[^"]*K4b[^"]*"[^}]*>—/.test(fundWorkspaceSrc),
  '(e) FundWorkspace.tsx KHÔNG còn ô "—" cho Lãi/Lỗ kỳ (đã thay số thật)');
assert(/pnl\.netVnd/.test(fundWorkspaceSrc), '(e) FundWorkspace.tsx render pnl.netVnd');

// ─── (f) D126 KỲ KHÔNG CẮT QUỸ GIỮ · Tầng 1 có CẢ HAI cột ────────────────
console.log('\n▪ (f) HoldingsPanel · Quỹ Giữ KHÔNG cắt kỳ · có CẢ HAI cột luỹ kế + trong kỳ');

// HoldingsPanel nhận contributions FULL (luỹ kế) — KHÔNG lọc `contributions` theo
// period, và KHÔNG truyền biến kiểu `contributionsCutByPeriod` vào
// sumStillHoldingByUser. Regex đọc cả body: chấm bất kỳ chuỗi
// `contributions...filter...period` trong khoảng 400 chars (đủ ôm arrow-fn body).
const CUT_BY_PERIOD_RE = /\bcontributions\b[\s\S]{0,400}?\.filter\([\s\S]{0,400}?\bperiod\.(from|to)\b/;
assert(!CUT_BY_PERIOD_RE.test(holdingsSrc), '(f) HoldingsPanel: 0 filter contributions theo period (Quỹ Giữ LUỸ KẾ · D126)');
// Chấm nhánh song song: biến contributions-đã-cắt truyền vào sumStillHoldingByUser.
const CUT_ARG_RE = /sumStillHoldingByUser\(\s*\{[\s\S]{0,400}?\bcontributions\s*:\s*[A-Za-z_]*(?:Cut|InPeriod|Filtered|ByPeriod|Period)[A-Za-z_]*/;
assert(!CUT_ARG_RE.test(holdingsSrc), '(f) HoldingsPanel: sumStillHoldingByUser nhận contributions ĐẦY ĐỦ (KHÔNG biến cắt-theo-kỳ)');
// contributionsInPeriod là subset RIÊNG (D126b · cột "Góp trong kỳ").
assert(/contributionsInPeriod/.test(holdingsSrc), '(f) HoldingsPanel nhận contributionsInPeriod (cột "Góp trong kỳ")');
// Có label "Góp trong kỳ" (DƯƠNG · Tầng 1 có cả hai cột).
assert(/Góp trong kỳ|Góp trong kỳ/.test(holdingsSrc), '(f) HoldingsPanel render header "Góp trong kỳ"');
// FundWorkspace pass đúng: HoldingsPanel nhận `contributions=` FULL + `contributionsInPeriod=` subset.
const FW_PASS_FULL = /HoldingsPanel[^]*?contributions=\{contributions\.map/;
assert(FW_PASS_FULL.test(fundWorkspaceSrc), '(f) FundWorkspace pass contributions FULL cho HoldingsPanel');
// page.tsx: contributionsInPeriod filter theo date (không phải filter cho Quỹ Giữ).
assert(/contributionsInPeriod/.test(fundPageSrc), '(f) fund/page.tsx tính contributionsInPeriod subset');

// ─── (g) MỘT BỘ CHỌN KỲ ──────────────────────────────────────────────────
console.log('\n▪ (g) Fund dùng LẠI DateRangePicker của /expenses (0 bản thứ hai)');

// §TREASURY-2-DOORS · D279 · GUARD ĐỔI CÓ CHỦ ĐÍCH · specifier dời khỏi thư mục route.
assert(/from\s+['"]@\/components\/timeframe\/DateRangePicker['"]/.test(fundWorkspaceSrc),
  '(g) FundWorkspace import DateRangePicker từ @/components/timeframe (D279)');
const datePickerDefs = allTs.filter((p) => {
  const s = stripComments(readFileSync(p, 'utf8'));
  return /export\s+default\s+function\s+DateRangePicker\b/.test(s);
});
assert(datePickerDefs.length === 1 && datePickerDefs[0] === DATE_PICKER,
  `(g) DateRangePicker định nghĩa ĐÚNG 1 chỗ (đo ${datePickerDefs.length})`);

// ─── (h) 3 MẪU N8 (§K5b BÀN GIAO N8 · git show 67d547f) ───────────────────
console.log('\n▪ (h) 3 mẫu N8 đã nối vào K5b hoặc giải trình rõ');

// BAD_MIX_A/B · nguyên văn từ 67d547f:81-82. Nối vào widget P&L — grep TOÀN
// src/ (mọi bề mặt), KHÔNG chỉ trang cụ thể (khuôn K4c-FIX-1 độ phủ).
const BAD_MIX_A = /\b(?:total)?[Ee]xp(?:ense)?[A-Za-z]*\s*[+\-]\s*(?:total)?[Cc]omm(?:ission)?[A-Za-z]*(?=\s*[,)\n;])/;
const BAD_MIX_B = /\b(?:total)?[Cc]omm(?:ission)?[A-Za-z]*\s*[+\-]\s*(?:total)?[Ee]xp(?:ense)?[A-Za-z]*(?=\s*[,)\n;])/;
const badMixHits = [];
for (const p of allTs) {
  const s = stripComments(readFileSync(p, 'utf8'));
  if (BAD_MIX_A.test(s) || BAD_MIX_B.test(s)) badMixHits.push(p.replace(ROOT, '').replace(/\\/g, '/'));
}
assert(badMixHits.length === 0,
  `(h-BAD_MIX) 0 biểu thức trộn expense ± commission qua +/- (đo ${badMixHits.length})${badMixHits.length ? ': ' + badMixHits.join(' · ') : ''}`);

// RED_EXP · RED_COMM (nguyên văn :91,:92) — cấm reduce trộn hai vế.
const RED_EXP = /reduce\(\([^)]*\)\s*=>\s*[^+]+\+\s*bucket\[[^\]]+\]\.expUsd/;
const RED_COMM = /reduce\(\([^)]*\)\s*=>\s*[^+]+\+\s*bucket\[[^\]]+\]\.commUsd/;
const redHits = [];
for (const p of allTs) {
  const s = stripComments(readFileSync(p, 'utf8'));
  if (RED_EXP.test(s) || RED_COMM.test(s)) redHits.push(p.replace(ROOT, '').replace(/\\/g, '/'));
}
assert(redHits.length === 0,
  `(h-RED_EXP/COMM) 0 reduce trộn expUsd/commUsd (đo ${redHits.length})${redHits.length ? ': ' + redHits.join(' · ') : ''}`);

// IMPORT_HELPER · REDEFINE_HELPER (:113,:119) — GIẢI TRÌNH: widget P&L KHÔNG
// tính Commission USD (dùng VNĐ trực tiếp). Bảo vệ vẫn giữ cho SCOPE khác
// (nếu bề mặt nào cần Commission USD phải IMPORT từ helper chung, không khai
// lại). K5b không đụng — chỉ kiểm rằng widget P&L KHÔNG import Commission USD.
const IMPORT_HELPER_RE = /import\s*\{[^}]*\bcommissionRowUsd(?:WithCtx)?\b[^}]*\}\s*from\s*['"]@\/lib\/analytics\/commission-usd['"]/;
assert(!IMPORT_HELPER_RE.test(fundPageSrc), '(h-IMPORT_HELPER) fund/page.tsx KHÔNG import commissionRowUsd (widget dùng VNĐ trực tiếp)');
const REDEFINE_HELPER_RE = /function\s+commissionRowUsd\s*\(/;
assert(!REDEFINE_HELPER_RE.test(fundPageSrc), '(h-REDEFINE_HELPER) fund/page.tsx KHÔNG khai lại commissionRowUsd');

// ADS_TAG_RE (:99) · BỎ CÓ GIẢI TRÌNH — K5b thay placeholder bằng số thật.
// Kiểm rằng chuỗi placeholder cũ KHÔNG còn xuất hiện.
assert(!/chờ dữ liệu statement-period|chờ dữ liệu statement-period/.test(expensesPageSrc + fundWorkspaceSrc),
  '(h-ADS_TAG bỏ) chuỗi "chờ dữ liệu statement-period" không còn — đã thay số thật');

// ─── (i) ĐỘ PHỦ (khuôn (l) K4c-FIX-1) ────────────────────────────────────
console.log('\n▪ (i) Độ phủ · mọi bề mặt hiển thị Ads Cost/P&L đều được chấm');

// K9a chèn giữa β + γ (D139a) · bề mặt thứ BA của `adsCostForPeriod`:
//   /treasury/reconciliation nuôi vế (e) TOTAL PAY VNĐ của phương trình đóng
//   8 số hạng (§K.2). MỘT nguồn (`adsCostForPeriod`) — BA bề mặt (K5b `/expenses`
//   + K5b Fund P&L + K9a Reconciliation) — RULE-3 nguyên vẹn. Guard này siết
//   chặt hơn: tập consumer đóng cho tới khi có D-decision mới.
const RECON_PAGE = join(SRC, 'app', '(dash)', 'treasury', 'reconciliation', 'page.tsx');
const REFS_WHITELIST = new Set([
  RATE_TS.replace(ROOT, '').replace(/\\/g, '/'),               // định nghĩa
  TREASURY_INDEX.replace(ROOT, '').replace(/\\/g, '/'),        // re-export
  EXPENSES_PAGE.replace(ROOT, '').replace(/\\/g, '/'),         // bề mặt 1 · K5b `/expenses`
  FUND_PAGE.replace(ROOT, '').replace(/\\/g, '/'),             // bề mặt 2 · K5b widget P&L Fund
  RECON_PAGE.replace(ROOT, '').replace(/\\/g, '/'),            // bề mặt 3 · K9a vế (e) phương trình 8 số hạng
]);
const refs = allTs.filter((p) => {
  const s = stripComments(readFileSync(p, 'utf8'));
  return /\badsCostForPeriod\b/.test(s);
});
const refsRel = refs.map((p) => p.replace(ROOT, '').replace(/\\/g, '/'));
// Đếm TỔNG vs TỔNG (CẤM .test()) — tất cả reference đều nằm trong whitelist.
const unknownRefs = refsRel.filter((r) => !REFS_WHITELIST.has(r));
assert(unknownRefs.length === 0,
  `(i) TỔNG file dùng adsCostForPeriod (${refsRel.length}) trùng whitelist (${REFS_WHITELIST.size}); 0 file lạ (đo ${unknownRefs.length})${unknownRefs.length ? ': ' + unknownRefs.join(' · ') : ''}`);
assert(refsRel.length === REFS_WHITELIST.size,
  `(i) Whitelist khớp TỔNG — mọi bề mặt đều được chấm (đo ${refsRel.length}/${REFS_WHITELIST.size})`);

// ─── (j) V0 · MÀN GÁN LOẠI TK ────────────────────────────────────────────
console.log('\n▪ (j) V0 · gán Loại TK: đường ghi + bulk + FOUNDER+ server + lối vào + 0 hằng');

// Đường ghi + gate FOUNDER+ server-side.
assert(/assign-account-type/.test(bulkApiSrc), '(j) bulk API có action "assign-account-type"');
assert(/hasWsRole\(session,\s*['"]FOUNDER['"]\)/.test(bulkApiSrc) && /action === 'assign-account-type'/.test(bulkApiSrc),
  '(j) bulk API gate FOUNDER+ cho assign-account-type (server-side · M3b)');
// Validate qua Taxonomy (D90 · MỞ) — cấm hằng union.
assert(/taxonomy\.findFirst\([^]*?kind:\s*['"]ACCOUNT_TYPE['"]/.test(bulkApiSrc),
  '(j) bulk API validate accountType qua Taxonomy(kind=ACCOUNT_TYPE)');
// Bulk button + dropdown ở client (chỉ hiện nếu canAssignAccountType).
assert(/assign-account-type/.test(accountsTableSrc), '(j) AccountsTableClient dispatch action "assign-account-type"');
assert(/canAssignAccountType/.test(accountsTableSrc), '(j) AccountsTableClient nhận canAssignAccountType (ẩn/hiện dropdown)');
// Page truyền accountTypes lấy từ Taxonomy (0 hằng).
assert(/kind:\s*['"]ACCOUNT_TYPE['"]/.test(accountsPageSrc), '(j) accounts/page.tsx đọc Taxonomy(ACCOUNT_TYPE)');
assert(!/\[\s*['"]Invoice['"]\s*,\s*['"]Ngưỡng['"]/.test(accountsTableSrc + accountsFilterSrc + accountsPageSrc),
  '(j) 0 hằng danh sách loại TK (Invoice·Ngưỡng) trong 3 file — luôn từ Taxonomy (D90 MỞ)');
// Có LỐI VÀO: /accounts phải có ít nhất 1 mục trong nav-data.ts.
assert(/href:\s*['"]\/accounts['"]/.test(navDataSrc), '(j) /accounts có lối vào ở nav-data.ts (D99 vế 3)');
// Filter "Chưa phân loại" trong AccountsFilter.
assert(/value=['"]null['"][^]*Chưa phân loại|Chưa phân loại/.test(accountsFilterSrc),
  '(j) AccountsFilter có option "(Chưa phân loại)" tường minh');

// ─── (k) V1b · TRẠNG THÁI RỖNG TƯỜNG MINH ────────────────────────────────
console.log('\n▪ (k) V1b · trạng thái rỗng: KHÔNG hiện 0 · KHÔNG bịa tỷ giá');

// ÂM: 0 `const ads[A-Za-z]* = 0` trong code Ads Cost (ADS_ZERO_RE giữ · D127b).
const ADS_ZERO_RE = /\b(?:const|let|var)\s+ads[A-Za-z]*\s*=\s*0\b/;
const adsZeroHits = [];
for (const p of allTs) {
  const s = stripComments(readFileSync(p, 'utf8'));
  if (ADS_ZERO_RE.test(s)) adsZeroHits.push(p.replace(ROOT, '').replace(/\\/g, '/'));
}
assert(adsZeroHits.length === 0,
  `(k) 0 nơi khai ads* = 0 · giữ nguyên D127b (đo ${adsZeroHits.length})${adsZeroHits.length ? ': ' + adsZeroHits.join(' · ') : ''}`);
// DƯƠNG: /expenses hiện "chưa có tỷ giá" + lối tới Fund Tầng 3.
assert(/chưa có tỷ giá|chưa có tỷ giá/i.test(expensesPageSrc),
  '(k) /expenses hiện "chưa có tỷ giá" (thay số bịa)');
assert(/\/treasury\/fund/.test(expensesPageSrc),
  '(k) /expenses có lối tới /treasury/fund (nơi nhập đợt nạp · Tầng 3)');
// DƯƠNG: hàm thuần TRẢ null cho từng vnd khi missing-rate/unclassified — không 0.
{
  const rows = [{ accountId: 1, accountType: null, monthKey: '2026-06', paymentsUsd: 100 }];
  const r = sumAdsCostForPeriod(rows, ['2026-06'], () => null);
  const uncRow = r.rowsEnriched.find((x) => x.status === 'unclassified');
  assert(uncRow && uncRow.vnd === null, '(k) rowsEnriched unclassified.vnd === null (không phải 0)');
}
{
  const rows = [{ accountId: 1, accountType: 'X', monthKey: '2026-06', paymentsUsd: 100 }];
  const r = sumAdsCostForPeriod(rows, ['2026-06'], () => null);
  const miss = r.rowsEnriched.find((x) => x.status === 'missing-rate');
  assert(miss && miss.vnd === null, '(k) rowsEnriched missing-rate.vnd === null (không phải 0)');
}

// ─── (l) HÀNH VI CUMSUM · paymentsUsdInMonth trên hình dạng snapshot THẬT ─
//
// FIX-1 · E20 (mới) — test hành vi PHẢI mang ngữ nghĩa THẬT của nguồn
// (`paymentsTotalUsd` LUỸ KẾ). Ca ĐỈNH kiểm chốt: luỹ kế đứng yên ⇒ tháng
// sau = 0 (không ra lại toàn bộ luỹ kế · bug "SUM chéo tháng nhân số tháng").
console.log('\n▪ (l) HÀNH VI CUMSUM · paymentsUsdInMonth (E20 — hình dạng snapshot thật)');

const D = (iso) => new Date(iso);

// l1 · Luỹ kế ĐỨNG YÊN 2 tháng ⇒ tháng sau = 0 (ca ĐỈNH của FIX-1).
{
  const snaps = [
    { capturedAt: D('2026-06-30T22:00:00Z'), paymentsTotalUsd: 5000 },   // cuối T6
    { capturedAt: D('2026-07-15T10:00:00Z'), paymentsTotalUsd: 5000 },   // giữa T7, không đổi
    { capturedAt: D('2026-07-31T22:00:00Z'), paymentsTotalUsd: 5000 },   // cuối T7, vẫn 5000
  ];
  const july = paymentsUsdInMonth(snaps, '2026-07');
  assert(july === 0, `(l1) luỹ kế đứng yên T6→T7 ⇒ T7 = 0 (đo ${july})`);
  const june = paymentsUsdInMonth(snaps, '2026-06');
  assert(june === 5000, `(l1) tháng đầu tiên có sync ⇒ full luỹ kế 5000 (đo ${june})`);
}

// l2 · Luỹ kế TĂNG DẦN 3 tháng ⇒ mỗi tháng ra ĐÚNG phần tăng;
// tổng kỳ = tăng TRỌN kỳ, KHÔNG = tổng ba luỹ kế.
{
  const snaps = [
    { capturedAt: D('2026-05-31T22:00:00Z'), paymentsTotalUsd: 1000 },
    { capturedAt: D('2026-06-30T22:00:00Z'), paymentsTotalUsd: 3000 },   // +2000
    { capturedAt: D('2026-07-31T22:00:00Z'), paymentsTotalUsd: 5000 },   // +2000
    { capturedAt: D('2026-08-31T22:00:00Z'), paymentsTotalUsd: 8000 },   // +3000
  ];
  const jun = paymentsUsdInMonth(snaps, '2026-06');
  const jul = paymentsUsdInMonth(snaps, '2026-07');
  const aug = paymentsUsdInMonth(snaps, '2026-08');
  assert(jun === 2000 && jul === 2000 && aug === 3000,
    `(l2) delta per-month đúng phần tăng · T6=2000 T7=2000 T8=3000 (đo ${jun} ${jul} ${aug})`);
  const kySum = jun + jul + aug;
  const wrongCumSum = 3000 + 5000 + 8000;    // BUG cũ: cộng ba luỹ kế = 16000
  assert(kySum === 7000, `(l2) tổng kỳ = tăng trọn kỳ = 7000 (đo ${kySum}) — KHÔNG = ${wrongCumSum} (bug SUM chéo)`);
}

// l3 · KHÔNG có snapshot trước kỳ ⇒ baseline = 0 (khuôn pickPrevPaymentsBaseline).
{
  const snaps = [
    { capturedAt: D('2026-07-15T10:00:00Z'), paymentsTotalUsd: 4500 },
    { capturedAt: D('2026-07-31T22:00:00Z'), paymentsTotalUsd: 6000 },
  ];
  const jul = paymentsUsdInMonth(snaps, '2026-07');
  assert(jul === 6000, `(l3) không có snapshot trước T7 ⇒ baseline=0, T7 = full luỹ kế cuối tháng = 6000 (đo ${jul})`);
  assert(Number.isFinite(jul) && jul >= 0, '(l3) không âm, không NaN');
}

// l4 · Snapshot cuối kỳ NULL ⇒ pick snapshot có value trước đó · giữ ngữ nghĩa.
{
  const snaps = [
    { capturedAt: D('2026-07-01T10:00:00Z'), paymentsTotalUsd: 100 },
    { capturedAt: D('2026-07-20T10:00:00Z'), paymentsTotalUsd: null },   // sync lỗi
    { capturedAt: D('2026-07-31T22:00:00Z'), paymentsTotalUsd: 250 },
  ];
  const jul = paymentsUsdInMonth(snaps, '2026-07');
  // start T7: snapshot có value trước 2026-07-01 = không có ⇒ prev = 0
  // end T8 (start T8 = 2026-08-01): snapshot mới nhất có value = 250
  assert(jul === 250, `(l4) NULL bị bỏ qua đúng cách; T7 = 250 (đo ${jul})`);
}

// l5 · Refund/adjustment (curr < prev) ⇒ clamp về 0, không âm (khuôn sumPeriodDiff).
{
  const snaps = [
    { capturedAt: D('2026-06-30T22:00:00Z'), paymentsTotalUsd: 5000 },
    { capturedAt: D('2026-07-31T22:00:00Z'), paymentsTotalUsd: 4700 },   // refund 300
  ];
  const jul = paymentsUsdInMonth(snaps, '2026-07');
  assert(jul === 0, `(l5) refund (curr < prev) clamp về 0 (đo ${jul})`);
}

// ─── HELPER · monthsInRangeInclusive ─────────────────────────────────────
console.log('\n▪ helper · monthsInRangeInclusive');
{
  const m = monthsInRangeInclusive('2026-06-15', '2026-08-10');
  assert(m.length === 3 && m[0] === '2026-06' && m[2] === '2026-08',
    `helper: kỳ 15/06 → 10/08 sinh 3 tháng [06,07,08] (đo ${m.length}: ${m.join(',')})`);
}

// ─── SUMMARY ─────────────────────────────────────────────────────────────
console.log(`\n${fail === 0 ? '✓' : '✗'} K5b guard: ${pass} pass · ${fail} fail`);
process.exit(fail === 0 ? 0 : 1);
