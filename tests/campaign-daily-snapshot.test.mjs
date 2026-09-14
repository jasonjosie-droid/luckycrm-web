// project-cockpit khối S · GUARD source-truth (2026-08-11).
//
// LUẬT ĐANG BẢO VỆ:
//   `CampaignDailyMetric.cost/clicks/impressions` là SNAPSHOT LUỸ KẾ ghi LẶP
//   (xem [[campaign-daily-metric-is-snapshot]]). Mọi SUM chéo ngày trực tiếp
//   trên bảng này = NHÂN số lần sync. Đúng: latest-per-campaign trước khi cộng.
//
// PHẠM VI 5 CALL-SITE PHẢI ĐI QUA HELPER (cập nhật 2026-08-11 · khối D):
//   1. src/lib/rollup.ts                              — bucket dailyBuckets + offerBuckets
//   2. src/lib/reports.ts                             — snapshot cost/clicks/impressions
//   3. src/lib/reports.ts                             — prevMetrics cost
//   4. src/lib/widget-data.ts                         — stat-spend-today
//   5. src/lib/cockpit/tab-view-loaders.ts            — W22 cockpit chi tiêu campaign
//      (dời từ campaigns/overview/page.tsx bởi IA/N1b-2 12/08 — luật mẹ
//      [[second-copy-always-drifts]]: shared component /affiliate-offers/[id]?tab=cockpit
//      + /campaigns/overview đều dùng chung loader này).
//
// 🟥 L6 lý do thêm: khối S đếm 4 call-site, khối D tạo call-site thứ 5
// (page.tsx W22 loadCampaignsForProject) mà guard không bao ⇒ đổi
// latestMetricPerCampaign → _sum ở đó sẽ phóng đại tiền 5.6× nhưng CI xanh.
// Cùng ca guard-canh-đúng-N-chỗ nhưng sửa N+1 chỗ đã dính ở Phase C
// (§AGGREGATE_DOMAIN thiếu 1 nhánh) — [[review-beyond-the-diff]] L6.
//
// 6 NƠI KHÁC (ai/analyze · timeseries · report-engine · anomaly · alerts/engine
// · widget-data:chart-spend-7d) là NỢ CÓ ĐỊA CHỈ, mỗi nơi 1 comment `🟡 NỢ ...
// khối S ...` trỏ về `[[campaign-daily-metric-is-snapshot]]`. Guard §(d) đếm
// đủ 6 comment "🟡 NỢ" — thiếu = ai đó xoá comment nợ mà không xử = ĐỎ.
//
// LUẬT MẸ ÁP DỤNG: [[second-copy-always-drifts]] — helper tồn tại 1 bản, tất
// cả IMPORT. §(b) cấm khai lại logic ở 5 file consumer.
//
// ĐỘT BIẾN 2 CHIỀU (theo [[review-beyond-the-diff]] L7):
//   SAI (phải ĐỎ): trả rollup.ts về `for (const m of metricsRaw)` (bypass helper)
//                  hoặc reports.ts về `.aggregate({ _sum: { cost }})`
//                  hoặc page.tsx bỏ helper, dùng `_sum: { cost }` inline
//                  hoặc page.tsx đổi `inv1.unresolvedCids` → `inv1.violated`
//                  hoặc page.tsx xoá nhánh `scope.moneyAxis === 'cumulative'`
//                  → hard-code banner "luỹ kế toàn thời" bất kể trục
//   ĐÚNG-VIẾT-KHÁC (phải XANH): đổi tên biến trung gian `latest`/`byCampaign`
//                  → `snap`/`byId`; đổi callback `(m) => m.campaignId`
//                  → `(r) => r.campaignId`; đổi `===` sang `!==` phủ định
//                  tương đương — bản chất giữ nguyên.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ campaign-daily-snapshot · GUARD source-truth (khối S)');

// Helper path chấp nhận CẢ HAI: `./analytics/...` (rollup/reports/widget-data
// trong src/lib) VÀ `@/lib/analytics/...` (page.tsx trong src/app). Không mở
// rộng lỏng lẻo — chỉ đúng 2 dạng đường dẫn hợp lệ trong dự án.
const HELPER_PATH_RE = /['"](?:\.\/|@\/lib\/)analytics\/campaign-metric-latest['"]/;

const rollupSrc       = readFileSync(join(SRC, 'lib', 'rollup.ts'), 'utf8');
const reportsSrc      = readFileSync(join(SRC, 'lib', 'reports.ts'), 'utf8');
const widgetDataSrc   = readFileSync(join(SRC, 'lib', 'widget-data.ts'), 'utf8');
const helperSrc       = readFileSync(join(SRC, 'lib', 'analytics', 'campaign-metric-latest.ts'), 'utf8');
// khối D · call-site thứ 5 · W22 cockpit chi tiêu campaign — dời sang loader
// module bởi IA/N1b-2 (12/08): shared bởi tab Cockpit của /affiliate-offers/[id] và
// /campaigns/overview thông qua <OfferCockpitView>.
const tabLoadersSrc   = readFileSync(join(SRC, 'lib', 'cockpit', 'tab-view-loaders.ts'), 'utf8');
// UI invariants của cockpit (F · G · scope.moneyAxis · W18) nằm trong OfferCockpitView.tsx
// (dời từ campaigns/overview/page.tsx cùng lượt).
const cockpitViewSrc  = readFileSync(join(SRC, 'components', 'cockpit', 'OfferCockpitView.tsx'), 'utf8');
// (e) băng đỏ INV-1 · SỐNG ở /affiliate-offers/page.tsx Summary strip (K-WT-BADGE-DROP
// 2026-08-31): trước đây (e) đọc cockpitViewSrc và message ghi "page.tsx" — nhắm nhầm
// file, target đã dời cùng dịp N1b-1 (D19) không ai đổi. K-WT-BADGE-DROP gỡ bản CHẾT
// trong OfferCockpitView (L-02 second-copy) và re-point (e) tới bản SỐNG. Lối δ · MASTER
// 31/08 · anchor object-agnostic để đứng qua rename prop `summary` (§NÂNG-LUẬT ứng viên
// ở ship report: assertion message phải khai đúng file guard thật sự đọc).
const affiliateOffersListSrc = readFileSync(join(SRC, 'app', '(dash)', 'affiliate-offers', 'page.tsx'), 'utf8');

// ═════════════════════════════════════════════════════════════════════════
// §(a) 4 CALL-SITE KHÔNG còn `_sum: { cost` trực tiếp trên campaignDailyMetric
//   Đây là chữ ký cũ của bug (aggregate + _sum cost / clicks / impressions).
//   Nếu quay lại pattern này ⇒ rollup phóng đại quay lại.
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (a) 5 file KHÔNG dùng `campaignDailyMetric.aggregate({ _sum: {`');

// Neo: bảng cụ thể + `.aggregate(` + `_sum:` + `cost` — pattern đặc trưng của bug.
// KHÔNG neo tới file cụ thể; neo tới đường ống Prisma.
const aggregateSumCostRe = /campaignDailyMetric\s*\.\s*aggregate\s*\([\s\S]{0,300}?_sum\s*:\s*\{[^}]*\bcost\b/;

for (const [name, src] of [
  ['rollup.ts', rollupSrc],
  ['reports.ts', reportsSrc],
  ['widget-data.ts', widgetDataSrc],
  ['lib/cockpit/tab-view-loaders.ts', tabLoadersSrc],
]) {
  assert(!aggregateSumCostRe.test(src),
    `(a) ${name} KHÔNG có \`campaignDailyMetric.aggregate({ _sum: { cost ... } })\` (pattern gây phóng đại)`);
}

// Neo phụ cho rollup.ts: KHÔNG được có `for (const m of metricsRaw)` — nếu
// ai đó bypass helper bằng cách iterate metricsRaw thay vì metrics filtered
// thì bug quay lại. Neo cả cấu trúc gọi trực tiếp.
const rollupBypassRe = /for\s*\(\s*const\s+\w+\s+of\s+metricsRaw\s*\)/;
assert(!rollupBypassRe.test(rollupSrc),
  '(a) rollup.ts KHÔNG có `for (const … of metricsRaw)` — bucket loop PHẢI dùng metrics đã lọc latest-per-campaign');

// ═════════════════════════════════════════════════════════════════════════
// §(b) 4 FILE consumer đều IMPORT helper từ 1 module, KHÔNG khai lại
//   Luật mẹ [[second-copy-always-drifts]] · helper là source of truth duy nhất.
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (b) 4 file consumer IMPORT latestMetricPerCampaign từ analytics/campaign-metric-latest');

const consumerFiles = [
  ['rollup.ts', rollupSrc],
  ['reports.ts', reportsSrc],
  ['widget-data.ts', widgetDataSrc],
  ['lib/cockpit/tab-view-loaders.ts', tabLoadersSrc],
];

for (const [name, src] of consumerFiles) {
  const importRe = new RegExp(
    `import[\\s\\S]*?\\blatestMetricPerCampaign\\b[\\s\\S]*?from\\s*${HELPER_PATH_RE.source}`,
  );
  assert(importRe.test(src),
    `(b) ${name} CÓ import latestMetricPerCampaign từ "(./|@/lib/)analytics/campaign-metric-latest"`);
}

// Cấm khai lại (mirror inline). Không được có `function latestMetricPerCampaign`
// hoặc `const latestMetricPerCampaign =` trong bất kỳ file consumer nào.
// (Cho phép `<T...>` generic sau tên hàm — vì kiểu redeclare tinh vi hay giữ
// signature generic của helper để trông "giống thật" hơn.)
const redeclareRe = /^\s*(?:export\s+)?(?:function|const|let|var)\s+latestMetricPerCampaign\s*(?:<[^>]*>\s*)?[=(]/m;
for (const [name, src] of consumerFiles) {
  assert(!redeclareRe.test(src),
    `(b) ${name} KHÔNG khai lại latestMetricPerCampaign (luật second-copy-always-drifts)`);
}

// ═════════════════════════════════════════════════════════════════════════
// §(c) HELPER có logic latest-per-campaign đúng
//   Không đo lỏng "hàm tồn tại" — đo NGỮ NGHĨA: signature nhận (rows, getCampaignId),
//   thân hàm có so sánh `row.date > prev.date` để giữ dòng mới nhất.
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (c) helper CÓ logic latest-per-campaign');

// Signature: export function latestMetricPerCampaign<...>(rows, getCampaignId)
const sigRe = /export\s+function\s+latestMetricPerCampaign\s*<[^>]+>\s*\(\s*rows\s*:\s*T\[\]\s*,\s*getCampaignId\s*:/;
assert(sigRe.test(helperSrc),
  '(c) helper CÓ signature `latestMetricPerCampaign<T>(rows: T[], getCampaignId: ...)`');

// Ngữ nghĩa "latest": so sánh row.date > prev.date. Đột biến `<` (giữ dòng cũ)
// sẽ FAIL ở đây — chính là ca "guard đo ngữ nghĩa, không đo tên hàm".
const latestSemanticRe = /row\.date\s*>\s*prev\.date/;
assert(latestSemanticRe.test(helperSrc),
  '(c) helper có so sánh `row.date > prev.date` (giữ dòng NGÀY MỚI NHẤT per campaign)');

// Map keyed by campaignId (không phải index/date/gì khác).
const mapKeyRe = /byCampaign\s*\.\s*set\s*\(\s*cid\s*,\s*row\s*\)/;
assert(mapKeyRe.test(helperSrc),
  '(c) helper set map key = cid (không phải date/index)');

// ═════════════════════════════════════════════════════════════════════════
// §(d) 6 NƠI 🟡 CÓ COMMENT NỢ trỏ về [[campaign-daily-metric-is-snapshot]]
//   Nợ CÓ ĐỊA CHỈ — không được xoá comment nợ mà không xử. Nếu tương lai ai đó
//   chuyển 1 nơi 🟡 sang latest-per-campaign, họ phải XOÁ comment 🟡 (đủ nghĩa
//   là đã trả nợ) — guard này khi đó vẫn xanh vì check `>=` không `===`.
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (d) 6 nơi 🟡 (hoặc còn lại) CÓ comment nợ trỏ về [[campaign-daily-metric-is-snapshot]]');

const yellowDebtPaths = [
  ['widget-data.ts',        join(SRC, 'lib', 'widget-data.ts')],
  ['ai/analyze.ts',         join(SRC, 'lib', 'ai', 'analyze.ts')],
  ['timeseries/route.ts',   join(SRC, 'app', 'api', 'dashboard', 'timeseries', 'route.ts')],
  ['report-engine.ts',      join(SRC, 'lib', 'report-engine.ts')],
  ['anomaly.ts',            join(SRC, 'lib', 'anomaly.ts')],
  ['alerts/engine.ts',      join(SRC, 'lib', 'alerts', 'engine.ts')],
];

// Neo: có comment chứa "🟡 NỢ" + "khối S" + "[[campaign-daily-metric-is-snapshot]]"
// trong file. Không neo dòng cụ thể — refactor di chuyển comment vẫn OK miễn còn.
const debtCommentRe = /🟡\s*NỢ[\s\S]{0,200}?\[\[campaign-daily-metric-is-snapshot\]\]/;

for (const [name, path] of yellowDebtPaths) {
  const src = readFileSync(path, 'utf8');
  assert(debtCommentRe.test(src),
    `(d) ${name} CÓ comment "🟡 NỢ ... [[campaign-daily-metric-is-snapshot]]"`);
}

// ═════════════════════════════════════════════════════════════════════════
// §(e) COCKPIT page.tsx · Băng đỏ W09 phải đọc `inv1.unresolvedCids/Usd`
//   KHÔNG được đọc `inv1.violated`/`inv1.violatingCids`.
//
// Bối cảnh (F2 · [[project-cockpit-f-shipped]]): `violated`/`violatingCids`
// RỖNG THEO CẤU TRÚC trên dữ liệu hiện tại (INNER JOIN đòi affiliateOfferId
// NOT NULL mà backfill để kẻ vi phạm ở NULL; `Campaign.derivedRefCode` = 0/85).
// Ai dựng băng đỏ đọc `violated` sẽ tạo cảnh báo KHÔNG BAO GIỜ kêu — chính là
// bẫy L4 "guard sai nguy hiểm hơn không guard". Nguồn đo được là `unresolvedCids`/
// `unresolvedUsd` (prod 11/08: 6 CID · $13.87).
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (e) affiliate-offers/page.tsx: Summary strip băng đỏ đọc unresolvedCids/Usd (đo được), CẤM đọc violated (rỗng theo cấu trúc)');

// K-WT-BADGE-DROP (2026-08-31 · MASTER δ · D317(c)-family field-name coupling):
// re-point (e) từ cockpitViewSrc (bản CHẾT, gỡ ở khối này theo L-02) sang
// affiliateOffersListSrc (Summary strip SỐNG · D19 · N1b-1). Anchor object-agnostic
// `\.\s*<field>\b` để đứng qua rename prop từ `inv1` → `summary` (live) mà vẫn
// đòi dấu chấm giữa (ý gốc :198 · không nhầm với var đồng tên).

// e1 · Có đọc unresolvedCids (positive — banner logic tồn tại).
const readUnresolvedCidsRe = /\.\s*unresolvedCids\b/;
assert(readUnresolvedCidsRe.test(affiliateOffersListSrc),
  '(e) affiliate-offers/page.tsx CÓ đọc `.unresolvedCids` (Summary strip băng đỏ dựa trên phép đo được · D19)');

// e2 · Có đọc unresolvedUsd (positive — hiện thành số tiền).
const readUnresolvedUsdRe = /\.\s*unresolvedUsd\b/;
assert(readUnresolvedUsdRe.test(affiliateOffersListSrc),
  '(e) affiliate-offers/page.tsx CÓ đọc `.unresolvedUsd` (băng đỏ nói THÀNH SỐ · DATA_CONTRACT §1)');

// e3 · KHÔNG đọc `.violated` — dùng nó = banner chết vì phép đo cấu trúc
// không-thể-khác-0 (F2). Neo tới `.violated` chứ không `violated` chung để
// tránh nhầm với text `!violated` trong comment/prose.
const readViolatedRe = /\.\s*violated\b/;
assert(!readViolatedRe.test(affiliateOffersListSrc),
  '(e) affiliate-offers/page.tsx KHÔNG đọc `.violated` (rỗng theo cấu trúc → banner chết)');

// e4 · KHÔNG đọc `.violatingCids` — cùng lý do.
const readViolatingCidsRe = /\.\s*violatingCids\b/;
assert(!readViolatingCidsRe.test(affiliateOffersListSrc),
  '(e) affiliate-offers/page.tsx KHÔNG đọc `.violatingCids` (rỗng theo cấu trúc → banner chết)');

// ═════════════════════════════════════════════════════════════════════════
// §(f) COCKPIT page.tsx · Rẽ nhánh theo `scope.moneyAxis`, KHÔNG hard-code
//   chuỗi trục tiền.
//
// Bối cảnh (F1 · [[project-cockpit-f-shipped]]): comm được kéo về LUỸ KẾ toàn
// thời để 7 chỉ số suy diễn không trộn hai trục. Payload phơi `moneyAxis:
// 'cumulative' | 'period'`. Khi mở lại theo kỳ (AccountStatementPeriod.
// campaigns có dữ liệu), server đổi field sang `'period'` — UI phải rẽ theo
// field, KHÔNG hard-code banner "luỹ kế toàn thời" bất kể trục.
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (f) cockpit page.tsx: rẽ nhánh theo scope.moneyAxis (không hard-code chuỗi trục)');

// f1 · Có đọc `scope.moneyAxis` (positive — field được sử dụng).
const readMoneyAxisRe = /\bscope\s*\.\s*moneyAxis\b/;
assert(readMoneyAxisRe.test(cockpitViewSrc),
  '(f) page.tsx CÓ đọc `scope.moneyAxis` (dùng field để rẽ nhánh)');

// f2 · Có ít nhất 1 so sánh `moneyAxis` với 'cumulative' HOẶC 'period'
// (rẽ nhánh thực sự — không chỉ đọc trơ để log). Chấp nhận `===`, `!==`,
// hoặc chuỗi bên trái/phải; đây là ĐÚNG-VIẾT-KHÁC hợp lệ.
const moneyAxisBranchRe = /moneyAxis\s*(?:===|!==)\s*['"](?:cumulative|period)['"]|['"](?:cumulative|period)['"]\s*(?:===|!==)\s*[a-zA-Z_.$]*moneyAxis/;
assert(moneyAxisBranchRe.test(cockpitViewSrc),
  '(f) page.tsx có so sánh `moneyAxis === \'cumulative\'|\'period\'` (rẽ nhánh, không hard-code)');

// ═════════════════════════════════════════════════════════════════════════
// §(g) RETIRED · K-AOD-β 2026-09-14 · D404 (Q-AOD-05 lối a · Jason phán
// 13/09) dropped the W18 "Tax·Fee·Adjustment" card from the cockpit spec
// entirely — the spec baked at :311-312 renders the grid empty. The anchor
// `{/* W18 · fmtUsd argument gate */}` no longer has a home, and there is
// no consumer of `header.feesTotalUsd` / `header.adjustmentTotalUsd` in the
// re-laid cockpit. Retire the guard here; the L2 mutation it caught (fmtUsd
// fallback via `||`) is now impossible because the code path it guarded has
// been deleted (feedback_rule_upgrade_candidates_are_not_backlog: guard's
// job is done · not deferred). If a future kỳ resurrects fees/adjustment
// surfaces, mint a new guard against the NEW anchor · do not resurrect this
// one against the old shape.
// ═════════════════════════════════════════════════════════════════════════

// ═════════════════════════════════════════════════════════════════════════
console.log(`\n▶ Kết quả: ${pass} pass · ${fail} fail`);
if (fail > 0) {
  console.log('\n🟥 GUARD FAIL — xem chi tiết ở trên.');
} else {
  console.log('\n✅ GUARD PASS. Runtime cần Jason chạy prod query mục §DoD-1 + rollup range verify.');
}
