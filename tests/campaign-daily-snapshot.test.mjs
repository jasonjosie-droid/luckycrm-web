// project-cockpit khối S · GUARD source-truth (2026-08-11).
//
// LUẬT ĐANG BẢO VỆ:
//   `CampaignDailyMetric.cost/clicks/impressions` là SNAPSHOT LUỸ KẾ ghi LẶP
//   (xem [[campaign-daily-metric-is-snapshot]]). Mọi SUM chéo ngày trực tiếp
//   trên bảng này = NHÂN số lần sync. Đúng: latest-per-campaign trước khi cộng.
//
// PHẠM VI 4 CALL-SITE PHẢI ĐI QUA HELPER:
//   1. src/lib/rollup.ts               — bucket dailyBuckets + offerBuckets
//   2. src/lib/reports.ts              — snapshot cost/clicks/impressions
//   3. src/lib/reports.ts              — prevMetrics cost
//   4. src/lib/widget-data.ts          — stat-spend-today
//
// 6 NƠI KHÁC (ai/analyze · timeseries · report-engine · anomaly · alerts/engine
// · widget-data:chart-spend-7d) là NỢ CÓ ĐỊA CHỈ, mỗi nơi 1 comment `🟡 NỢ ...
// khối S ...` trỏ về `[[campaign-daily-metric-is-snapshot]]`. Guard §(c) đếm
// đủ 6 comment "🟡 NỢ" — thiếu = ai đó xoá comment nợ mà không xử = ĐỎ.
//
// LUẬT MẸ ÁP DỤNG: [[second-copy-always-drifts]] — helper tồn tại 1 bản, tất
// cả IMPORT. §(b) cấm khai lại logic ở 4 file consumer.
//
// ĐỘT BIẾN 2 CHIỀU (theo [[review-beyond-the-diff]] L7):
//   SAI (phải ĐỎ): trả rollup.ts về `for (const m of metricsRaw)` (bypass helper)
//                  hoặc reports.ts về `.aggregate({ _sum: { cost }})`
//   ĐÚNG-VIẾT-KHÁC (phải XANH): đổi tên biến trung gian `metrics` trong rollup
//                  → `metricsFiltered`; đổi callback `(m) => m.campaign.id`
//                  → `(row) => row.campaign.id`; đổi thứ tự reduce (impressions
//                  trước cost) — bản chất giữ nguyên.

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

const HELPER_PATH_RE = /['"]\.\/analytics\/campaign-metric-latest['"]/;

const rollupSrc     = readFileSync(join(SRC, 'lib', 'rollup.ts'), 'utf8');
const reportsSrc    = readFileSync(join(SRC, 'lib', 'reports.ts'), 'utf8');
const widgetDataSrc = readFileSync(join(SRC, 'lib', 'widget-data.ts'), 'utf8');
const helperSrc     = readFileSync(join(SRC, 'lib', 'analytics', 'campaign-metric-latest.ts'), 'utf8');

// ═════════════════════════════════════════════════════════════════════════
// §(a) 4 CALL-SITE KHÔNG còn `_sum: { cost` trực tiếp trên campaignDailyMetric
//   Đây là chữ ký cũ của bug (aggregate + _sum cost / clicks / impressions).
//   Nếu quay lại pattern này ⇒ rollup phóng đại quay lại.
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (a) 4 file KHÔNG dùng `campaignDailyMetric.aggregate({ _sum: {`');

// Neo: bảng cụ thể + `.aggregate(` + `_sum:` + `cost` — pattern đặc trưng của bug.
// KHÔNG neo tới file cụ thể; neo tới đường ống Prisma.
const aggregateSumCostRe = /campaignDailyMetric\s*\.\s*aggregate\s*\([\s\S]{0,300}?_sum\s*:\s*\{[^}]*\bcost\b/;

for (const [name, src] of [
  ['rollup.ts', rollupSrc],
  ['reports.ts', reportsSrc],
  ['widget-data.ts', widgetDataSrc],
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
// §(b) 3 FILE consumer đều IMPORT helper từ 1 module, KHÔNG khai lại
//   Luật mẹ [[second-copy-always-drifts]] · helper là source of truth duy nhất.
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (b) 3 file consumer IMPORT latestMetricPerCampaign từ analytics/campaign-metric-latest');

for (const [name, src] of [
  ['rollup.ts', rollupSrc],
  ['reports.ts', reportsSrc],
  ['widget-data.ts', widgetDataSrc],
]) {
  const importRe = new RegExp(
    `import[\\s\\S]*?\\blatestMetricPerCampaign\\b[\\s\\S]*?from\\s*${HELPER_PATH_RE.source}`,
  );
  assert(importRe.test(src),
    `(b) ${name} CÓ import latestMetricPerCampaign từ "./analytics/campaign-metric-latest"`);
}

// Cấm khai lại (mirror inline). Không được có `function latestMetricPerCampaign`
// hoặc `const latestMetricPerCampaign =` trong bất kỳ file consumer nào.
const redeclareRe = /^\s*(?:export\s+)?(?:function|const|let|var)\s+latestMetricPerCampaign\s*[=(]/m;
for (const [name, src] of [
  ['rollup.ts', rollupSrc],
  ['reports.ts', reportsSrc],
  ['widget-data.ts', widgetDataSrc],
]) {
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
console.log(`\n▶ Kết quả: ${pass} pass · ${fail} fail`);
if (fail > 0) {
  console.log('\n🟥 GUARD FAIL — xem chi tiết ở trên.');
} else {
  console.log('\n✅ GUARD PASS. Runtime cần Jason chạy prod query mục §DoD-1 + rollup range verify.');
}
