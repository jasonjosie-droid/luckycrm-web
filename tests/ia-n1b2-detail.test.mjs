// IA/N1b-2 (2026-08-12) · SOURCE-TRUTH GUARD cho trang /affiliate-offers/[id] 6 tabs.
// KT/K2b (2026-08-14) · V5 rebase: đổi tên route /projects → /affiliate-offers (D64).
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng số — luật mẹ
// second-copy-always-drifts). Bất biến kiểm 6 điều (EXECUTOR §3b V2):
//
//   (a) TABS whitelist page.tsx = ['cockpit','profile','ads','commission','cashflow','history']
//       đúng thứ tự, đúng 6 slug. Đột biến xoá/đổi 1 slug ⇒ ĐỎ.
//   (b) CockpitTab.tsx KHÔNG chứa literal /wt=/ (0 badge W** trên tab).
//       Đột biến thêm `wt="W02"` vào 1 Card ⇒ ĐỎ. Luật 20 + 25.
//   (c) OfferCockpitView.tsx CHỨA ref switcher — regex `?r=` (hoặc buildRefHref
//       trả về `?...r=`) + link "Quay lại tổng ref".
//   (d) CockpitTab.tsx dùng COUNT CID gán (`cidCount === 0`) cho empty-state,
//       KHÔNG dùng `offer.status === 'RUNNING'` (§4.5b · guard d).
//   (e) CommissionTab.tsx IMPORT CommissionEntryForm từ path chuẩn
//       `@/components/commission/CommissionEntryForm` và KHÔNG khai lại
//       `<input>` cho earnedMonth/grossAmount (§4.5g chốt 3 · luật mẹ).
//   (f) AdsTab.tsx bám spec §3.1 + §3.2 · Affiliate Profile table (7 <th>) +
//       Campaigns table (14 <th>) · tổng = 21 <th> · nút "Export XLSX" trỏ
//       `/api/export/campaigns` (D406 · Q-AOD-08 phán 13/09 · endpoint vẫn
//       CSV đến K-EXPORT-XLSX kỳ 4 · luật 22 giữ entry-point).
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều (EXECUTOR §3b V2 mẫu):
//   • SAI: xoá 1 tab (giảm 5) → ĐỎ (a) · ĐÚNG-VIẾT-KHÁC: đổi thứ tự nội dung
//     trong 1 tab → XANH.
//   • SAI: thêm `wt="W02"` vào 1 Card trong CockpitTab → ĐỎ (b) ·
//     ĐÚNG-VIẾT-KHÁC: rename `Card → OfferCard` giữ không prop wt → XANH.
//   • SAI: xoá khối ref switcher OfferCockpitView → ĐỎ (c) · ĐÚNG-VIẾT-KHÁC:
//     rename `refs → offerRefs` → XANH.
//   • SAI: empty-state dùng `offer.status === 'RUNNING'` → ĐỎ (d) ·
//     ĐÚNG-VIẾT-KHÁC: rename biến COUNT `cidCount → cnt` → XANH.
//   • SAI: dán lại `<input placeholder="Kỳ">` vào Commission tab → ĐỎ (e) ·
//     ĐÚNG-VIẾT-KHÁC: import với alias khác vẫn cùng path → XANH.
//   • SAI: xoá 1 <th> khỏi AdsTab (còn 20 tổng thay vì 21) → ĐỎ (f) ·
//     ĐÚNG-VIẾT-KHÁC: đổi thứ tự cột nội bộ 1 bảng → XANH.
// Revert đột biến bằng `cp` backup — TUYỆT ĐỐI KHÔNG `git checkout --`.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const PAGE_PATH = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', 'page.tsx');
const COCKPIT_TAB = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'CockpitTab.tsx');
const PROFILE_TAB = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'ProfileTab.tsx');
const ADS_TAB = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'AdsTab.tsx');
const COMMISSION_TAB = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'CommissionTab.tsx');
const CASHFLOW_TAB = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'CashflowTab.tsx');
const HISTORY_TAB = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'HistoryTab.tsx');
const OFFER_VIEW = join(ROOT, 'src', 'components', 'cockpit', 'OfferCockpitView.tsx');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

/**
 * Strip line + block comments để guard match CODE thật, không phải comment
 * (cùng lớp bài học `feedback_source_truth_guard_regex_anchors` — bắt được
 * ĐỘT BIẾN thật, không kêu vì mô tả trong docstring).
 * Giữ nguyên vị trí ký tự bằng cách thay bằng space.
 */
function stripComments(src) {
  // block /* ... */
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  // line // ... (không nhầm với URL `http://` — chỉ khớp `//` đứng ngay sau
  // ký tự không phải `:` hoặc đầu dòng)
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

console.log('\n▶ ia/N1b-2 · offer detail 6-tab source-truth guard');

// ─── (a) TABS whitelist đúng 6 slug + thứ tự ──────────────────────────────
console.log('\n▪ (a) page.tsx TABS whitelist = 6 slug đúng thứ tự');

const pageSrc = readFileSync(PAGE_PATH, 'utf8');
// Regex neo cú pháp (feedback_source_truth_guard_regex_anchors): TABS = [ ... ] as const
const TABS_RE = /const\s+TABS\s*=\s*\[([^\]]+)\]\s*as\s+const\s*;/;
const tabsMatch = TABS_RE.exec(pageSrc);
assert(!!tabsMatch, 'page.tsx có khai báo `const TABS = [...] as const;`');
if (tabsMatch) {
  // Extract slug từ mảng — cắt theo dấu phẩy, trim quotes.
  const slugs = tabsMatch[1]
    .split(',')
    .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean);
  const EXPECTED = ['cockpit', 'profile', 'ads', 'commission', 'cashflow', 'history'];
  assert(
    slugs.length === EXPECTED.length && slugs.every((s, i) => s === EXPECTED[i]),
    `TABS đúng ${EXPECTED.length} slug và đúng thứ tự: [${EXPECTED.join(', ')}] (đọc được: [${slugs.join(', ')}])`,
  );
}
// (sanity control) 6 file tab component tồn tại và đúng tên.
const tabFiles = [
  ['CockpitTab', COCKPIT_TAB],
  ['ProfileTab', PROFILE_TAB],
  ['AdsTab', ADS_TAB],
  ['CommissionTab', COMMISSION_TAB],
  ['CashflowTab', CASHFLOW_TAB],
  ['HistoryTab', HISTORY_TAB],
];
for (const [name, path] of tabFiles) {
  try {
    const s = readFileSync(path, 'utf8');
    assert(s.length > 0, `(sanity) ${name}.tsx tồn tại và không rỗng`);
  } catch (e) {
    bad(`(sanity) ${name}.tsx đọc được — LỖI: ${e.message}`);
  }
}

// ─── (b) CockpitTab.tsx KHÔNG chứa literal `wt=` ──────────────────────────
console.log('\n▪ (b) CockpitTab.tsx KHÔNG chứa literal `wt=` (0 badge W**)');

const cockpitTabSrcRaw = readFileSync(COCKPIT_TAB, 'utf8');
const cockpitTabSrc = stripComments(cockpitTabSrcRaw);
// Regex neo: `wt=` — chỉ khớp prop JSX `wt="W02"` hoặc `wt={...}`. Chạy trên
// bản đã strip comment ⇒ không nhầm với text `wt` trong docstring.
const WT_PROP_RE = /\bwt\s*=\s*['"{]/;
assert(
  !WT_PROP_RE.test(cockpitTabSrc),
  'CockpitTab.tsx KHÔNG có prop JSX `wt=...` trong CODE (0 badge W** trên tab · §4.5b + luật 20+25)',
);
// (sanity control) — mutation-based, not source-based.
// K-WT-BADGE-DROP (2026-08-31 · D329) gỡ mọi prop `wt=` khỏi OfferCockpitView cùng
// nhánh showBadgeWt (route /campaigns/overview đã xoá ở 6e980cd Wave 4). Sanity
// cũ đọc source OfferCockpitView và đòi có `wt=` để "chứng minh regex kêu được"
// — sau K-WT-BADGE-DROP không còn `wt=` nào ⇒ sanity control cũ chuyển sang lỗi
// dương giả. Đổi sang chứng minh regex bằng chuỗi mock — cùng ý (regex bites),
// không còn phụ thuộc vào source có wt= hay không (D329 · lối tương tự
// EXEMPTIONS.verify: chèn fixture thay vì grep tree).
assert(
  WT_PROP_RE.test('<Card wt={someExpr}>'),
  '(sanity) regex WT_PROP_RE kêu được với chuỗi mock `<Card wt={someExpr}>` — chứng minh assertion trên không phải dương giả',
);
// Giữ đọc offerViewSrc cho (c) ref switcher assertions dưới.
const offerViewSrcRaw = readFileSync(OFFER_VIEW, 'utf8');
const offerViewSrc = stripComments(offerViewSrcRaw);

// ─── (c) OfferCockpitView.tsx CHỨA ref switcher ────────────────────────────
console.log('\n▪ (c) OfferCockpitView.tsx CHỨA ref switcher + link "Quay lại tổng ref"');

// Ref switcher dùng buildRefHref(r.refId) — tạo URL có `r=`. Text link
// "Quay lại tổng ref" xuất hiện khi isRefView.
const REF_SWITCHER_TEXT_RE = /Quay lại tổng ref/;
const REF_HREF_BUILDER_RE = /buildRefHref\s*\(\s*r\.refId\s*\)/;
assert(
  REF_HREF_BUILDER_RE.test(offerViewSrc),
  'OfferCockpitView có gọi `buildRefHref(r.refId)` (mỗi ref chip → URL riêng, cùng cơ chế page.tsx:623-655)',
);
assert(
  REF_SWITCHER_TEXT_RE.test(offerViewSrc),
  'OfferCockpitView có link "Quay lại tổng ref" khi isRefView',
);
// (sanity control) CockpitTab TRUYỀN buildRefHref có `r=` để đảm bảo base
// path mới của /affiliate-offers/[id] mang `?r=` (KT/K2b · D64).
const REF_HREF_R_EQ_RE = /buildRefHref[\s\S]*?[?&]r=\$\{r\}/;
assert(
  REF_HREF_R_EQ_RE.test(cockpitTabSrc),
  'CockpitTab truyền `buildRefHref={(r) => .../?r=${r}}` — deep-link `?r=` giữ nguyên tên (§3 bảng deep-link)',
);

// ─── (d) CockpitTab empty-state theo COUNT CID, KHÔNG theo status ─────────
console.log('\n▪ (d) CockpitTab empty-state theo COUNT CID gán, CẤM offer.status ≠ RUNNING');

// PHẢI có: prisma.googleAdsAccount.count(...) + `cidCount === 0`
const COUNT_CIDS_RE = /prisma\.googleAdsAccount\.count/;
const CIDCOUNT_ZERO_RE = /cidCount\s*===\s*0/;
assert(
  COUNT_CIDS_RE.test(cockpitTabSrc),
  'CockpitTab đo empty-state qua `prisma.googleAdsAccount.count(...)` (SQL-đo-được · §4.1)',
);
assert(
  CIDCOUNT_ZERO_RE.test(cockpitTabSrc),
  'CockpitTab so `cidCount === 0` — điều kiện dữ liệu, không phải status',
);
// PHẢI KHÔNG có: offer.status === 'RUNNING' / status ≠ 'RUNNING'
const STATUS_RUNNING_RE = /offer\.status\s*[!=]==?\s*['"]RUNNING['"]/;
assert(
  !STATUS_RUNNING_RE.test(cockpitTabSrc),
  'CockpitTab KHÔNG so `offer.status === \'RUNNING\'` (DEMO_NOTES §2 dòng 178 SAI, PLAN thắng · luật 21)',
);

// ─── (e) CommissionTab import CommissionEntryForm + KHÔNG khai lại <input>─
console.log('\n▪ (e) CommissionTab import CommissionEntryForm từ path chuẩn + KHÔNG dán <input> Kỳ');

const commTabSrcRaw = readFileSync(COMMISSION_TAB, 'utf8');
const commTabSrc = stripComments(commTabSrcRaw);
// Whitelist đường import — chỉ chấp nhận đúng path chuẩn
// `@/components/commission/CommissionEntryForm` (đường alias project) hoặc
// relative đủ chính xác. KHÔNG chấp nhận copy inline.
const IMPORT_RE = /import\s+(\w+)\s+from\s+['"]@\/components\/commission\/CommissionEntryForm['"]/;
const importMatch = IMPORT_RE.exec(commTabSrc);
assert(
  !!importMatch,
  'CommissionTab import default từ `@/components/commission/CommissionEntryForm` (whitelist path chuẩn)',
);
// PHẢI KHÔNG có <input> với placeholder "Kỳ" hay "1500.00" trong file này —
// đó là dấu hiệu ai đó dán lại form.
const INPUT_KY_RE = /<input[^>]*placeholder\s*=\s*["'][^"']*[Kk]ỳ/;
const INPUT_1500_RE = /<input[^>]*placeholder\s*=\s*["']1500\.00/;
assert(
  !INPUT_KY_RE.test(commTabSrc),
  'CommissionTab KHÔNG chứa `<input placeholder="Kỳ...">` (form phải tái dùng CommissionEntryForm — §4.5g chốt 3)',
);
assert(
  !INPUT_1500_RE.test(commTabSrc),
  'CommissionTab KHÔNG chứa `<input placeholder="1500.00">` (dấu hiệu paste form gross amount inline)',
);

// ─── (f) AdsTab bảng campaigns + Affiliate Profile + nút Export XLSX ──────
// K-AOD-δ (2026-09-14 · Master 3 · D398 · D405 · D406 · Q-AOD-08 phán):
//   · Campaigns table lên 14 cột (spec:560-573 · +Profile Code · +Link Ref)
//   · Affiliate Profile table thêm mới với 7 cột (spec:516-522)
//     ⇒ tổng <th> = 14 + 7 = 21
//   · Nút "Export XLSX" (D406) — endpoint vẫn CSV `/api/export/campaigns`
//     đến khi K-EXPORT-XLSX kỳ 4 (SHIP §Notes ghi lại debt anchor).
console.log('\n▪ (f) AdsTab · 7 + 14 <th> = 21 · Export XLSX → /api/export/campaigns (D406 · luật 22)');

const adsTabSrcRaw = readFileSync(ADS_TAB, 'utf8');
const adsTabSrc = stripComments(adsTabSrcRaw);
// Đếm `<th` (headers) trong file — Affiliate Profile (7) + Campaigns (14) = 21.
const thMatches = adsTabSrc.match(/<th\b/g) ?? [];
assert(
  thMatches.length === 21,
  `AdsTab đúng 21 <th> tổng cộng — Affiliate Profile (7) + Campaigns (14) — spec:516-522 + 560-573 (đọc được: ${thMatches.length})`,
);
// Nút Export XLSX trỏ đúng endpoint /api/export/campaigns (luật 22 · endpoint
// giữ CSV đến K-EXPORT-XLSX kỳ 4 · D406 chỉ thay label ngay hôm nay).
const EXPORT_HREF_RE = /href\s*=\s*["']\/api\/export\/campaigns["']/;
assert(
  EXPORT_HREF_RE.test(adsTabSrc),
  'AdsTab có nút Export trỏ `/api/export/campaigns` (luật 22 — không mồ côi entry-point sau redirect /campaigns)',
);
// Nhãn "Export XLSX" theo D406 (Q-AOD-08 phán 13/09) — label đổi ngay hôm
// nay dù endpoint vẫn CSV; K-EXPORT-XLSX kỳ 4 sẽ nối format.
assert(
  /Export XLSX/.test(adsTabSrc),
  'AdsTab dùng nhãn "Export XLSX" (D406 · Q-AOD-08 phán 13/09 · endpoint CSV nợ K-EXPORT-XLSX kỳ 4)',
);
assert(
  !/Export CSV/.test(adsTabSrc),
  'AdsTab KHÔNG còn nhãn "Export CSV" — bị D406 supersede (nhãn XLSX everywhere)',
);

// ─── SUMMARY ──────────────────────────────────────────────────────────────
console.log(`\n▶ ia/N1b-2 · offer detail guard: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
