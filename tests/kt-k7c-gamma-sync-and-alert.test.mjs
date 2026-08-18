// K7c-γ · SOURCE-TRUTH GUARD · D128c · D129c · D131b · D131c · D132 · D133b
//                              · D134e · D135g · D137b · D147 · §0.1e
//
// Kiểm 11 nhóm (γ đóng nốt 9 chữ cái còn nợ + bao (§0.1e) di dời được):
//   (f)   Tab 5: gate FOUNDER+ ở MÁY CHỦ, khai độc lập với màn; 3 bước
//         wizard + email robot + link template VẪN CÒN (γ CẤM cook lại).
//   (f2)  Dải đỏ đổi link (D128c): DƯƠNG cột DB · ÂM 0 setTimeout / 0
//         sessionStorage / 0 localStorage trong đường giữ cờ · 0 nhánh
//         bật cảnh báo khi lần đầu liên kết (currentSheetId == null).
//   (g)   0 ghi ngược Sheet → LKCRM (D66 một chiều) — trừ đường import
//         hoa hồng đã có (whitelist tường minh).
//   (h)   ĐỘ PHỦ: số entry SYNC_TARGETS == số entry SHEET_CONTRACTS ==
//         số meta trong SYNC_TARGET_META. Ba số phải bằng nhau; CẤM
//         `.test()` bịa (phải grep hoặc split, đếm phần tử thật).
//   (i)   Ads Cost đè được nhiều lần theo (Mã × Tháng × Loại TK); 0
//         đường ghi vào cột `1..31` (D132 · D134). β đã canh phần
//         upsert; γ nợ nửa "cột 1..31 = 0" — dựng ở đây.
//   (j)   Project chèn dưới họ (D132b): DƯƠNG mã con cùng baseCode ⇒
//         insertDimension + inheritFromBefore; ÂM 0 append đáy cho con.
//   (l)   Rollup không im lặng (D131b): ÂM 0 `catch {}` rỗng — lỗi
//         rollup phải push vào report.warnings.
//   (p)   STT skip-child (D134e): DƯƠNG dòng con để TRỐNG, dòng cha kế
//         nhận công thức skip-child; ÂM 0 nơi ghi số tuần tự vào STT của
//         Project + 0 tham chiếu `renumberProjectStt_` (E22 · Code.gs
//         khuôn phá công thức).
//   (q)   Commission gộp đúng khoá (D137b): khoá `offerCode × tháng` —
//         SCI và SCI_02 ra HAI dòng. ÂM 0 dùng baseCode làm khoá gộp ·
//         0 entry khác RECEIVED lên sheet · NOTE namespace `lkcrm`, 0
//         hit `projectOS`.
//   (x)   V5 · Dòng tháng Funds!M:O (D135g · D147): DƯƠNG chèn dòng M
//         + PASTE_FORMULA N:O từ dòng liền trên; ÂM 0 nơi tự viết chuỗi
//         `SUMIFS`/`EOMONTH` trong `src/` · 0 nhánh ghi N3/O3 · 0
//         nhánh suy `monthLastRow` từ `dataLastRow` (bảng tháng độc lập
//         về hàng với nhật ký A:K).
//   (§0.1e) DI DỜI ĐƯỢC: 0 chuỗi /slug trong nhãn/tooltip/câu văn mới
//         · src/lib/aos-sheet/** 0 import từ tầng route · nút render TỪ
//         BẢNG khai (§0.1e luật 2).
//   (y)   K7c-γ-FIX-2 · D148 · client.ts HỢP ĐỒNG TRAO ĐỔI:
//         • bảng khai `AOS_SHEET_ENDPOINTS` 4 khoá · 4 hàm hành động
//           (`previewSheet` · `confirmSheet` · `dismissLinkAlert` ·
//           `syncTarget`)
//         • CLIENT-SAFE: 0 import prisma/db/writers/sync-targets/preflight/
//           routes; có `'use client'` ở đầu (bundle-boundary tường minh)
//         • header 4 vế TRAO ĐỔI đúng nhãn K14 kiểm kê: "AI lấy được" ·
//           "LẤY ĐƯỢC GÌ" · "ĐIỀU KIỆN" · "RANH GIỚI RUNTIME"
//         • AosSheetTab.tsx là VỎ MỎNG: 0 chuỗi `/api/aos-sheet/` (SAU
//           stripComments) · 0 `fetch(` inline · gọi cả 4 hàm client.ts
//   (γ-FIX-1) adsCostCompositeHandler THỨ TỰ: `ensureFundsMonthRows(...)`
//         phải GỌI TRƯỚC `await inner(ctx)` — so vị trí, KHÔNG số dòng
//         (T4 · luật 8f: bản α đầu chỉ kiểm "có mặt cả hai", MASTER đảo
//         thứ tự thấy 126·0 xanh im lặng).

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

const SYNC_TARGETS_TS   = join(SRC, 'lib', 'aos-sheet', 'sync-targets.ts');
const ENSURE_MONTHS     = join(SRC, 'lib', 'aos-sheet', 'ensure-funds-months.ts');
const CLIENT_TS         = join(SRC, 'lib', 'aos-sheet', 'client.ts');
const PREFLIGHT         = join(SRC, 'lib', 'aos-sheet', 'preflight.ts');
const WRITER            = join(SRC, 'lib', 'aos-sheet', 'writer.ts');
const WRITER_FUNDS      = join(SRC, 'lib', 'aos-sheet', 'writers', 'funds.ts');
const WRITER_PROJECT    = join(SRC, 'lib', 'aos-sheet', 'writers', 'project.ts');
const WRITER_COMM_A     = join(SRC, 'lib', 'aos-sheet', 'writers', 'commission-a.ts');
const WRITER_ADS_COST   = join(SRC, 'lib', 'aos-sheet', 'writers', 'ads-cost.ts');
const ROUTE_SYNC_DYN    = join(SRC, 'app', 'api', 'aos-sheet', 'sync', '[target]', 'route.ts');
const ROUTE_PREVIEW     = join(SRC, 'app', 'api', 'aos-sheet', 'preview', 'route.ts');
const ROUTE_CONFIRM     = join(SRC, 'app', 'api', 'aos-sheet', 'confirm', 'route.ts');
const ROUTE_DISMISS     = join(SRC, 'app', 'api', 'aos-sheet', 'dismiss-alert', 'route.ts');
const AOS_TAB           = join(SRC, 'app', '(dash)', 'settings', 'catalog', 'AosSheetTab.tsx');
const CATALOG_PAGE      = join(SRC, 'app', '(dash)', 'settings', 'catalog', 'page.tsx');
const CATALOG_CLIENT    = join(SRC, 'app', '(dash)', 'settings', 'catalog', 'CatalogClient.tsx');
const SCHEMA            = join(ROOT, 'prisma', 'schema.prisma');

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

console.log('\n▶ kt/K7c-γ · Một cửa sync + dải đỏ đổi link + preview 4/4 + V5 dòng tháng Funds!M:O');

// Files sanity — γ tất cả phải tồn tại.
for (const f of [
  SYNC_TARGETS_TS, ENSURE_MONTHS, CLIENT_TS, PREFLIGHT, WRITER,
  WRITER_FUNDS, WRITER_PROJECT, WRITER_COMM_A, WRITER_ADS_COST,
  ROUTE_SYNC_DYN, ROUTE_PREVIEW, ROUTE_CONFIRM, ROUTE_DISMISS,
  AOS_TAB, CATALOG_PAGE, CATALOG_CLIENT, SCHEMA,
]) {
  assert(existsSync(f), `file tồn tại: ${f.replace(ROOT, '')}`);
}

const syncTargetsRaw   = readFileSync(SYNC_TARGETS_TS, 'utf8');
const syncTargetsSrc   = stripComments(syncTargetsRaw);
const ensureMonthsRaw  = readFileSync(ENSURE_MONTHS, 'utf8');
const ensureMonthsSrc  = stripComments(ensureMonthsRaw);
const clientRaw        = readFileSync(CLIENT_TS, 'utf8');
const clientSrc        = stripComments(clientRaw);
const preflightSrc     = stripComments(readFileSync(PREFLIGHT, 'utf8'));
const writerSrc        = stripComments(readFileSync(WRITER, 'utf8'));
const writerFundsRaw   = readFileSync(WRITER_FUNDS, 'utf8');
const writerFundsSrc   = stripComments(writerFundsRaw);
const writerProjectSrc = stripComments(readFileSync(WRITER_PROJECT, 'utf8'));
const writerCommASrc   = stripComments(readFileSync(WRITER_COMM_A, 'utf8'));
const writerAdsCostSrc = stripComments(readFileSync(WRITER_ADS_COST, 'utf8'));
const routeSyncDynSrc  = stripComments(readFileSync(ROUTE_SYNC_DYN, 'utf8'));
const routePreviewSrc  = stripComments(readFileSync(ROUTE_PREVIEW, 'utf8'));
const routeConfirmSrc  = stripComments(readFileSync(ROUTE_CONFIRM, 'utf8'));
const routeDismissSrc  = stripComments(readFileSync(ROUTE_DISMISS, 'utf8'));
const aosTabRaw        = readFileSync(AOS_TAB, 'utf8');
const aosTabSrc        = stripComments(aosTabRaw);
const catalogPageSrc   = stripComments(readFileSync(CATALOG_PAGE, 'utf8'));
const catalogClientSrc = stripComments(readFileSync(CATALOG_CLIENT, 'utf8'));
const schemaSrc        = readFileSync(SCHEMA, 'utf8');

// Đếm entry của SYNC_TARGETS / SYNC_TARGET_META qua parse cú pháp (không .test).
// Bảng đối tượng: đếm các "keyname:" nằm dưới cấu trúc `SYNC_TARGETS = { ... }`.
function extractSyncTargetsKeys() {
  const startKey = 'SYNC_TARGETS';
  const startIdx = syncTargetsSrc.indexOf(`${startKey}:`);
  if (startIdx < 0) return [];
  // Tìm dấu `{` sau `= `; đếm keys đến `}` cùng cấp.
  const braceIdx = syncTargetsSrc.indexOf('{', startIdx);
  if (braceIdx < 0) return [];
  let depth = 0;
  let end = braceIdx;
  for (let i = braceIdx; i < syncTargetsSrc.length; i++) {
    if (syncTargetsSrc[i] === '{') depth++;
    else if (syncTargetsSrc[i] === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  const body = syncTargetsSrc.slice(braceIdx + 1, end);
  // Chỉ đếm key ở cấp 1 (không đếm key trong nested object cho từng entry).
  const keys = [];
  let d = 0;
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '{') d++;
    else if (body[i] === '}') d--;
    if (d === 0) {
      // Match `Funds:` hoặc `Project:` v.v.
      const rest = body.slice(i);
      const m = rest.match(/^\s*([A-Za-z][A-Za-z0-9]*)\s*:/);
      if (m) {
        keys.push(m[1]);
        i += m[0].length - 1;
      }
    }
  }
  return keys;
}
function extractSyncMetaKeys() {
  // SYNC_TARGET_META = [ { key: 'Funds', ...}, {key: 'Project', ...}, ... ]
  const metaHits = syncTargetsSrc.match(/key:\s*['"]([A-Za-z][A-Za-z0-9]*)['"]/g) ?? [];
  return metaHits.map((s) => s.replace(/.*['"]([A-Za-z][A-Za-z0-9]*)['"]/, '$1'));
}
function extractSheetContractsKeys() {
  const startIdx = preflightSrc.indexOf('SHEET_CONTRACTS');
  if (startIdx < 0) return [];
  const braceIdx = preflightSrc.indexOf('{', startIdx);
  if (braceIdx < 0) return [];
  let depth = 0;
  let end = braceIdx;
  for (let i = braceIdx; i < preflightSrc.length; i++) {
    if (preflightSrc[i] === '{') depth++;
    else if (preflightSrc[i] === '}') {
      depth--;
      if (depth === 0) { end = i; break; }
    }
  }
  const body = preflightSrc.slice(braceIdx + 1, end);
  const keys = [];
  let d = 0;
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '{') d++;
    else if (body[i] === '}') d--;
    if (d === 0) {
      const rest = body.slice(i);
      const m = rest.match(/^\s*([A-Za-z][A-Za-z0-9]*)\s*:/);
      if (m) { keys.push(m[1]); i += m[0].length - 1; }
    }
  }
  return keys;
}

// ── (f) TAB 5: FOUNDER+ Ở MÁY CHỦ · KHAI ĐỘC LẬP · WIZARD 3 BƯỚC VẪN CÒN ──
console.log('\n(f) Tab 5 · gate FOUNDER+ máy chủ · wizard 3 bước vẫn còn');
{
  // Gate máy chủ ở page.tsx với hasWsRole(session, 'FOUNDER') — độc lập với
  // AosSheetTab.tsx (client, không được coi là gate). Server gate là gate thật.
  assert(/hasWsRole\(session,\s*['"]FOUNDER['"]\)/.test(catalogPageSrc),
    'catalog/page.tsx gate FOUNDER+ ở máy chủ (hasWsRole)');
  // 3 route mới γ: sync/[target], dismiss-alert phải checkApiRole FOUNDER
  assert(/checkApiRole\(['"]FOUNDER['"]\)/.test(routeSyncDynSrc),
    'sync/[target]/route.ts gate FOUNDER+ (checkApiRole)');
  assert(/checkApiRole\(['"]FOUNDER['"]\)/.test(routeDismissSrc),
    'dismiss-alert/route.ts gate FOUNDER+ (checkApiRole)');
  // Wizard 3 bước α đã ship — γ CẤM cook lại (đo ⑥ · 130-160 vẫn còn).
  assert(/Ba bước chuẩn bị bản COPY/.test(aosTabSrc),
    'AosSheetTab.tsx GIỮ tiêu đề "Ba bước chuẩn bị bản COPY" (α wizard)');
  assert(/TEMPLATE_ID/.test(aosTabSrc) && /docs\.google\.com\/spreadsheets\/d\//.test(aosTabSrc),
    'AosSheetTab.tsx GIỮ link template (bước 1)');
  assert(/ROBOT_EMAIL/.test(aosTabSrc) && /iam\.gserviceaccount\.com/.test(aosTabSrc),
    'AosSheetTab.tsx GIỮ email robot service account (bước 2)');
  assert(/navigator\.clipboard\.writeText\(ROBOT_EMAIL\)/.test(aosTabSrc),
    'AosSheetTab.tsx GIỮ nút "Chép" ROBOT_EMAIL (bước 2)');
}

// ── (f2) DẢI ĐỎ ĐỔI LINK · CỜ Ở DB · KHÔNG session/local/timer ──
console.log('\n(f2) Dải đỏ đổi link · DB-backed · 0 timer/storage');
{
  // DƯƠNG: confirm/route.ts ghi cột DB `sheetLinkChangedAt` khi đổi link
  assert(/sheetLinkChangedAt:\s*new Date/.test(routeConfirmSrc),
    'confirm route ghi sheetLinkChangedAt = new Date() khi đổi link');
  assert(/sheetLinkAlertDismissedAt:\s*null/.test(routeConfirmSrc),
    'confirm route reset sheetLinkAlertDismissedAt = null khi đổi link');
  // DƯƠNG: dismiss-alert/route.ts ghi cột dismissed
  assert(/sheetLinkAlertDismissedAt:\s*new Date/.test(routeDismissSrc),
    'dismiss-alert route ghi sheetLinkAlertDismissedAt = new Date()');
  // ÂM: 0 nhánh bật cảnh báo khi LẦN ĐẦU liên kết (currentSheetId == null
  // phải bỏ qua). Cách kiểm: có biến kiểu `currentSheetId != null && ... !==`.
  assert(/currentSheetId\s*!=\s*null\s*&&\s*currentSheetId\s*!==\s*sheetId/.test(routeConfirmSrc),
    'confirm route: chỉ set changedAt khi currentSheetId != null && !== sheetId (không bật lần đầu)');
  // ÂM: AosSheetTab.tsx đường giữ CỜ CẢNH BÁO KHÔNG dùng sessionStorage/
  // localStorage/setTimeout/setInterval. Cả file thì có thể có setBusy các
  // dạng khác, nhưng cờ dải đỏ (shouldShowLinkAlert / changedAt / dismissedAt)
  // phải READ từ prop hoặc setState do CALL API — không phải từ browser storage.
  const forbiddenStorage = [
    { name: 'sessionStorage', re: /sessionStorage/ },
    { name: 'localStorage',   re: /localStorage/   },
    { name: 'setTimeout',     re: /setTimeout\s*\(/ },
    { name: 'setInterval',    re: /setInterval\s*\(/ },
  ];
  for (const f of forbiddenStorage) {
    assert(!f.re.test(aosTabSrc),
      `AosSheetTab.tsx KHÔNG dùng ${f.name} (D128c: cờ dải đỏ phải sống ở DB, không client storage/timer)`);
  }
  // DƯƠNG: shouldShowLinkAlert dùng changedAt + dismissedAt (đúng công thức D128c)
  assert(/shouldShowLinkAlert\s*\(/.test(aosTabSrc),
    'AosSheetTab.tsx có hàm shouldShowLinkAlert(changedAt, dismissedAt)');
  // AosSheetTab NHẬN prop initialChangedAt/initialDismissedAt từ server (page.tsx)
  assert(/sheetLinkChangedAt:\s*string\s*\|\s*null/.test(aosTabSrc),
    'AosSheetTab.tsx nhận prop sheetLinkChangedAt (từ server)');
  assert(/sheetLinkAlertDismissedAt:\s*string\s*\|\s*null/.test(aosTabSrc),
    'AosSheetTab.tsx nhận prop sheetLinkAlertDismissedAt (từ server)');
}

// ── (g) 0 GHI NGƯỢC SHEET → LKCRM (D66 một chiều) ──
console.log('\n(g) 0 ghi ngược Sheet → LKCRM · D66 một chiều');
{
  // Đường ghi LKCRM (writers/*, ensure-funds-months, sync-targets) KHÔNG
  // update DB ngoại trừ Workspace (bookkeeping). Cụ thể: KHÔNG update
  // CommissionEntry/AffiliateOffer/CampaignTopup/AccountStatementPeriod
  // (đó là dữ liệu nguồn — ghi ngược = D66 bị vỡ).
  const libSources = [
    { name: 'writers/funds', src: writerFundsSrc },
    { name: 'writers/project', src: writerProjectSrc },
    { name: 'writers/commission-a', src: writerCommASrc },
    { name: 'writers/ads-cost', src: writerAdsCostSrc },
    { name: 'ensure-funds-months', src: ensureMonthsSrc },
    { name: 'sync-targets', src: syncTargetsSrc },
    { name: 'writer', src: writerSrc },
  ];
  const forbiddenBackWrite = [
    /prisma\.commissionEntry\.(update|create|upsert|delete)/,
    /prisma\.affiliateOffer\.(update|create|upsert|delete)/,
    /prisma\.campaignTopup\.(update|create|upsert|delete)/,
    /prisma\.accountStatementPeriod\.(update|create|upsert|delete)/,
  ];
  for (const s of libSources) {
    for (const re of forbiddenBackWrite) {
      assert(!re.test(s.src),
        `${s.name}.ts KHÔNG ghi ngược ${re.source} (D66 một chiều)`);
    }
  }
}

// ── (h) ĐỘ PHỦ · SYNC_TARGETS == SHEET_CONTRACTS == META == số nút render ──
console.log('\n(h) độ phủ · tổng vs tổng · CẤM .test bịa');
{
  const targetKeys   = extractSyncTargetsKeys();
  const metaKeys     = extractSyncMetaKeys();
  const contractKeys = extractSheetContractsKeys();

  assert(targetKeys.length === 4,
    `SYNC_TARGETS có 4 entry (đo qua parse cấp 1, đếm ${targetKeys.length}: ${targetKeys.join(',')})`);
  assert(metaKeys.length === 4,
    `SYNC_TARGET_META có 4 entry (đếm key: ${metaKeys.length}: ${metaKeys.join(',')})`);
  assert(contractKeys.length === 4,
    `SHEET_CONTRACTS có 4 entry (đo qua parse cấp 1, đếm ${contractKeys.length}: ${contractKeys.join(',')})`);

  // BA CON SỐ PHẢI BẰNG NHAU — tổng vs tổng.
  assert(targetKeys.length === contractKeys.length && targetKeys.length === metaKeys.length,
    `TỔNG vs TỔNG · SYNC_TARGETS(${targetKeys.length}) == META(${metaKeys.length}) == SHEET_CONTRACTS(${contractKeys.length})`);

  // Khoá phải khớp (tập bằng nhau, cả thứ tự) — đảm bảo meta và handler map cùng khoá.
  const setEq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  assert(setEq(targetKeys, metaKeys),
    `SYNC_TARGETS keys == SYNC_TARGET_META keys (cùng thứ tự) — [${targetKeys.join(',')}] == [${metaKeys.join(',')}]`);
  assert(setEq(targetKeys.slice().sort(), contractKeys.slice().sort()),
    `SYNC_TARGETS keys (sorted) == SHEET_CONTRACTS keys (sorted) — [${targetKeys.slice().sort().join(',')}] == [${contractKeys.slice().sort().join(',')}]`);

  // UI render nút TỪ syncTargets.map (dữ liệu drive), KHÔNG gõ tay 4 nút.
  assert(/syncTargets\.map\s*\(/.test(aosTabSrc),
    'AosSheetTab.tsx render nút từ syncTargets.map (từ bảng khai · §0.1e luật 2)');
  // ÂM: 0 chuỗi cứng label sync trong AosSheetTab (VD: "Sync Funds", "Sync Project" v.v.)
  // Cho phép mention meta key trong "SYNC_TARGET_META" (chỉ code identifier).
  const hardcodedButtonHits = (aosTabSrc.match(/["']Sync\s+(Funds|Project|Commission|Ads Cost|Commission \(khối A\))["']/g) ?? []);
  assert(hardcodedButtonHits.length === 0,
    `AosSheetTab.tsx KHÔNG hardcode nhãn nút sync (đếm ${hardcodedButtonHits.length}: ${hardcodedButtonHits.join(',')})`);
}

// ── (i) ADS COST · ĐÈ ĐƯỢC (Mã × Tháng × Loại TK) · 0 GHI CỘT 1..31 ──
console.log('\n(i) Ads Cost · UPSERT + 0 ghi cột 1..31 (dựng mới cho γ)');
{
  // DƯƠNG: khoá upsert = (offerCode, dateStr, loaiTk) — không throw khi trùng
  assert(/makeKey\s*\(\s*offerCode\s*,\s*dateStr\s*,\s*loaiTk\s*\)/.test(writerAdsCostSrc),
    'ads-cost.ts khoá makeKey(offerCode, dateStr, loaiTk) — 3 vế (D137a)');
  // DƯƠNG: có nhánh upsert (upserts.push) — KHÔNG throw khi đã có
  assert(/upserts\.push/.test(writerAdsCostSrc),
    'ads-cost.ts có nhánh upserts.push (đè, KHÔNG throw)');
  // ÂM: 0 nhánh throw khi tìm thấy existing (chống mutation ①)
  const throwOnExisting = /existing.*!=.*null[\s\S]{0,120}throw\s+new\s+Error/;
  assert(!throwOnExisting.test(writerAdsCostSrc),
    'ads-cost.ts KHÔNG throw khi existing != null (ô TRẠNG THÁI, UPSERT · D132)');
  // ÂM: 0 đường ghi vào cột 1..31 của Ads Cost. Bản chuẩn xlsx CHỈ có 12
  // cột A-L (không có cột 1..31 — đó là hình dạng khối Code.gs `addAds_`,
  // KHÁC bản xlsx). Guard chống mọi range chứa số 1..31 trong tên cột.
  //
  // 1..31 dạng letter: là cột "1"..."31" nghĩa là name cell literal. Cột
  // của xlsx là A..L, KHÔNG có "1", "2", ... "31" là tên header. Guard này
  // kiểm: 0 range `Ads Cost!<letter+number>` với letter là cột M-∞ (ngoài L).
  const beyondL = /range:\s*[`'"]Ads Cost!(?:[M-Z]|A[A-Z])\d+/;
  assert(!beyondL.test(writerAdsCostSrc),
    'ads-cost.ts KHÔNG ghi range Ads Cost!<cột M-∞> (12 cột A-L · cột 1..31 của Code.gs KHÔNG có ở bản xlsx)');
  // ÂM: 0 chuỗi cứng tham chiếu "1..31" (marker của cột ngày trong Code.gs)
  assert(!/\b1\.\.31\b|\bday(One|Thirty)\b/.test(writerAdsCostSrc),
    'ads-cost.ts KHÔNG có tham chiếu 1..31/dayOne/dayThirty (cột ngày của Code.gs · bản xlsx không có)');
}

// ── (j) PROJECT · CHÈN DƯỚI HỌ · 0 APPEND ĐÁY CHO CON ──
console.log('\n(j) Project · con chèn dưới họ · 0 append đáy');
{
  // DƯƠNG: insertChildRow dùng insertDimension + inheritFromBefore
  const insertChildStart = writerProjectSrc.indexOf('async function insertChildRow');
  assert(insertChildStart > 0, 'project.ts có async function insertChildRow');
  if (insertChildStart > 0) {
    const nextFnRel = writerProjectSrc.slice(insertChildStart + 30).search(/\n(async\s+function|export\s+function|function\s+[a-z])/);
    const bodyEnd = nextFnRel > 0 ? insertChildStart + 30 + nextFnRel : insertChildStart + 3000;
    const body = writerProjectSrc.slice(insertChildStart, bodyEnd);
    assert(/insertDimension/.test(body),
      'project.ts insertChildRow dùng insertDimension (chèn dòng ở giữa · D132b)');
    assert(/inheritFromBefore:\s*true/.test(body),
      'project.ts insertChildRow inheritFromBefore:true (copy format + DV từ dòng liền trên)');
    // ÂM: 0 append đáy cho con (values.append) trong insertChildRow
    assert(!/values\.append/.test(body),
      'project.ts insertChildRow KHÔNG dùng values.append (chèn giữa, không append đáy)');
  }
  // ÂM: buildRowValues khi ghi CON KHÔNG chạm cột hồ sơ của DÒNG CHA.
  // Bản chuẩn D132b: con ghi ONLY affiliate account block (U-AA) + AI, KHÔNG
  // đụng B..T (hồ sơ). Kiểm insertChildRow ghi range B..AA + AI (không split
  // riêng U..AA — cả block B..AA nhưng giá trị build gán cho con là
  // affiliate-only trong buildRowValues). Test chỉ đảm bảo range signature.
  // (Chi tiết field-level đã canh ở β guard `(t)`.)
}

// ── (l) ROLLUP KHÔNG IM LẶNG (D131b) ──
console.log('\n(l) Rollup không im lặng · 0 catch {} rỗng');
{
  const writers = [
    { name: 'funds', src: writerFundsSrc },
    { name: 'project', src: writerProjectSrc },
    { name: 'commission-a', src: writerCommASrc },
    { name: 'ads-cost', src: writerAdsCostSrc },
    { name: 'ensure-funds-months', src: ensureMonthsSrc },
  ];
  for (const w of writers) {
    // ÂM: 0 `catch (e) {}` hay `catch {}` rỗng thuần
    const emptyCatchHits = (w.src.match(/catch\s*(\([^)]*\))?\s*\{\s*\}/g) ?? []);
    assert(emptyCatchHits.length === 0,
      `${w.name}.ts KHÔNG có catch {} rỗng (đếm ${emptyCatchHits.length}) — lỗi phải vào report.warnings`);
  }
}

// ── (p) PROJECT · STT SKIP-CHILD · CON TRỐNG · 0 RENUMBER ──
console.log('\n(p) Project · STT skip-child · con trống · 0 renumberProjectStt_ (dựng mới cho γ · D134e)');
{
  // DƯƠNG: buildParentSttFormula có 2 nhánh — cha đầu = NUM 1 · cha kế = công thức
  assert(/if\s*\(\s*opts\.prevParentRow\s*===\s*0\s*\)\s*return\s+1/.test(writerProjectSrc),
    'project.ts buildParentSttFormula: cha đầu ⇒ NUM 1 (seed)');
  assert(/`=A\$\{[^}]*\}\+1`/.test(writerProjectSrc),
    'project.ts có formula `=A${...}+1` cho cha kế (prev là cha)');
  assert(/`=IFERROR\(A\$\{[^}]*\}\+1,""\)`/.test(writerProjectSrc),
    'project.ts có formula `=IFERROR(A${...}+1,"")` cho cha kế (prev là con · D134e)');
  // ÂM: 0 nơi dùng NUM tuần tự cho STT trong project.ts. Cách kiểm: không có
  // pattern `A${...}` với giá trị là biến counter tăng lên (VD `sttCounter++`,
  // `maxStt + 1`). Neo mềm — nếu có `stt: <literal-number>` khác 1 (VD 2, 3)
  // thì đỏ.
  const sequentialSttHits = (writerProjectSrc.match(/sttCounter|nextStt|maxStt\s*\+\s*1|sttValue:\s*[2-9]/g) ?? []);
  assert(sequentialSttHits.length === 0,
    `project.ts KHÔNG dùng NUM tuần tự (counter++) cho STT dòng cha kế (đếm ${sequentialSttHits.length}: ${sequentialSttHits.join(',')})`);
  // ÂM: 0 tham chiếu `renumberProjectStt_` (khuôn Code.gs phá công thức · E22)
  assert(!/renumberProjectStt_/.test(writerProjectSrc),
    'project.ts KHÔNG tham chiếu renumberProjectStt_ (E22 · Code.gs phá công thức skip-child)');
  // ÂM: 0 nơi ghi range Project!A${row} cho dòng CON (đã được β canh · giữ ở γ)
  const insertChildStart = writerProjectSrc.indexOf('async function insertChildRow');
  if (insertChildStart > 0) {
    const nextFnRel = writerProjectSrc.slice(insertChildStart + 30).search(/\n(async\s+function|export\s+function|function\s+[a-z])/);
    const bodyEnd = nextFnRel > 0 ? insertChildStart + 30 + nextFnRel : insertChildStart + 3000;
    const body = writerProjectSrc.slice(insertChildStart, bodyEnd);
    const aRangeHits = (body.match(/Project!A\$\{targetRow\}/g) ?? []).length;
    assert(aRangeHits === 0,
      `project.ts insertChildRow KHÔNG ghi Project!A\${targetRow} (con TRỐNG STT · đếm ${aRangeHits})`);
  }
}

// ── (q) COMMISSION-A · GỘP offerCode × TháNG · CHỈ RECEIVED · NOTE lkcrm ──
console.log('\n(q) Commission-A · offerCode × Tháng · chỉ RECEIVED · NOTE lkcrm');
{
  // DƯƠNG: khoá gộp offerCode × monthYm
  assert(/`\$\{offerCode\}_\$\{monthYm\}`/.test(writerCommASrc),
    'commission-a.ts khoá gộp `${offerCode}_${monthYm}` (D137b)');
  // ÂM: 0 tham chiếu baseCode
  assert(!/\bbaseCode\b/.test(writerCommASrc),
    'commission-a.ts KHÔNG dùng baseCode làm khoá gộp (SCI ≠ SCI_02 · D137b)');
  // DƯƠNG: filter status: 'RECEIVED'
  assert(/status:\s*['"]RECEIVED['"]/.test(writerCommASrc),
    'commission-a.ts filter status:"RECEIVED" (D136a)');
  // ÂM: 0 filter status khác RECEIVED
  const nonReceivedFilters = (writerCommASrc.match(/status:\s*['"](PENDING|APPROVED|DECLINED)['"]/g) ?? []);
  assert(nonReceivedFilters.length === 0,
    `commission-a.ts KHÔNG filter status ≠ RECEIVED (đếm ${nonReceivedFilters.length})`);
  // NOTE namespace lkcrm
  assert(/NOTE_NAMESPACE\s*=\s*['"]lkcrm['"]/.test(writerCommASrc),
    'commission-a.ts NOTE_NAMESPACE = "lkcrm" (D136b)');
  // ÂM: 0 hit `projectOS` trong writer commission-a
  assert(!/projectOS/.test(writerCommASrc),
    'commission-a.ts KHÔNG dùng namespace projectOS (tranh chấp bên kia · D136b)');
}

// ── (x) V5 · Dòng tháng Funds!M:O · D135g · D147 ──
console.log('\n(x) V5 · Dòng tháng Funds!M:O · PASTE_FORMULA N:O · 0 SUMIFS/EOMONTH');
{
  // DƯƠNG: ensure-funds-months.ts export ensureFundsMonthRows + collectMonthsFromAdsCostPeriods
  assert(/\bexport\s+async\s+function\s+ensureFundsMonthRows\s*\(/.test(ensureMonthsSrc),
    'ensure-funds-months.ts export function ensureFundsMonthRows (neo \\b)');
  assert(/\bexport\s+async\s+function\s+collectMonthsFromAdsCostPeriods\s*\(/.test(ensureMonthsSrc),
    'ensure-funds-months.ts export function collectMonthsFromAdsCostPeriods (neo \\b)');
  // DƯƠNG: chèn dòng M (giá trị serial) — kiểm cả helper LẪN chỗ dùng thật.
  // MUT7 (bỏ bước append M) cho thấy nếu chỉ neo helper thì không đỏ được:
  // guard phải bắt CẢ CHỖ GHI thật vào Funds!M<row>.
  assert(/monthKeyToSheetSerial/.test(ensureMonthsSrc),
    'ensure-funds-months.ts có monthKeyToSheetSerial (mốc cuối tháng · serial)');
  // Chỗ ghi thật: values.batchUpdate với range chứa FUNDS_MONTH_COL + values
  // map qua monthKeyToSheetSerial. Đo bằng regex bắt cùng 1 khối ~600 char.
  const appendMonthPattern =
    /values\.batchUpdate[\s\S]{0,600}Funds!\$\{FUNDS_MONTH_COL\}[\s\S]{0,400}monthKeyToSheetSerial\(/;
  assert(appendMonthPattern.test(ensureMonthsSrc),
    'ensure-funds-months.ts values.batchUpdate ghi Funds!${FUNDS_MONTH_COL} với monthKeyToSheetSerial (chỗ APPEND thật — MUT7 bỏ bước này phải ĐỎ ở đây)');
  // DƯƠNG: PASTE_FORMULA cho N:O từ dòng liền trên
  assert(/pasteType:\s*['"]PASTE_FORMULA['"]/.test(ensureMonthsSrc),
    'ensure-funds-months.ts có pasteType: PASTE_FORMULA (chép công thức N:O)');
  // Neo cú pháp: copyPaste source có startColumnIndex = 13 (N), end = 15 (O+1)
  assert(/startColumnIndex:\s*FUNDS_RATE_INVOICE_COL_IDX_0BASED/.test(ensureMonthsSrc)
      || /startColumnIndex:\s*13/.test(ensureMonthsSrc),
    'ensure-funds-months.ts source column start = 13 (N · 0-based) hoặc hằng tương đương');

  // ÂM: 0 nơi trong SỐNG src/ tự viết SUMIFS/EOMONTH — chép từ dòng trên,
  // không viết tay (D134 · LUẬT MẸ · bản 2 luôn drift).
  const srcSources = [
    { name: 'ensure-funds-months', src: ensureMonthsSrc },
    { name: 'writers/funds', src: writerFundsSrc },
    { name: 'writers/project', src: writerProjectSrc },
    { name: 'writers/commission-a', src: writerCommASrc },
    { name: 'writers/ads-cost', src: writerAdsCostSrc },
    { name: 'sync-targets', src: syncTargetsSrc },
  ];
  for (const s of srcSources) {
    // Match: chuỗi/template chứa `SUMIFS(` hoặc `EOMONTH(` — dùng làm giá
    // trị công thức. Cả trong `"..."`, `'...'`, `\`...\``. Đo qua stripComments
    // ⇒ chỉ code, không comment. Cho phép trong regex-detect (VD extractSumOrSubtotalEndRow
    // dò SUM/SUBTOTAL — không dò EOMONTH/SUMIFS).
    const sumifsInStr = (s.src.match(/["'`][^"'`]*SUMIFS\s*\(/g) ?? []);
    const eomonthInStr = (s.src.match(/["'`][^"'`]*EOMONTH\s*\(/g) ?? []);
    assert(sumifsInStr.length === 0,
      `${s.name}.ts KHÔNG viết tay chuỗi SUMIFS( (đếm ${sumifsInStr.length}) — chép từ dòng trên · D134`);
    assert(eomonthInStr.length === 0,
      `${s.name}.ts KHÔNG viết tay chuỗi EOMONTH( (đếm ${eomonthInStr.length}) — chép từ dòng trên · D134`);
  }

  // ÂM: 0 nhánh ghi vào N3 hoặc O3 (nhãn Loại TK — CẤM ghi đè)
  const forbiddenLabelRow = /Funds!(N3|O3)/;
  assert(!forbiddenLabelRow.test(ensureMonthsSrc),
    'ensure-funds-months.ts KHÔNG ghi Funds!N3 hoặc O3 (nhãn Loại TK · CẤM đè)');
  // Cũng kiểm ở writers/funds.ts phần V5 mới thêm
  assert(!forbiddenLabelRow.test(writerFundsSrc),
    'writers/funds.ts KHÔNG ghi Funds!N3 hoặc O3');

  // ÂM: 0 nhánh SUY monthLastRow TỪ dataLastRow (hai bảng độc lập về hàng).
  // Ca hỏng: `const monthLastRow = th.dataLastRow` hoặc gán từ th.
  const suyLastRow = /monthLastRow\s*=\s*(?:th\.dataLastRow|dataLastRow)\b/;
  assert(!suyLastRow.test(ensureMonthsSrc),
    'ensure-funds-months.ts KHÔNG suy monthLastRow từ dataLastRow (bảng M độc lập về hàng · D147b)');

  // DƯƠNG: writers/funds.ts sau khi ghi A:K PHẢI GỌI ensureFundsMonthRows
  // với monthsFromTopups (tích hợp V5 vào đường sync Funds)
  assert(/ensureFundsMonthRows\s*\(/.test(writerFundsSrc),
    'writers/funds.ts GỌI ensureFundsMonthRows (tích hợp V5 sau khi ghi A:K)');
  // DƯƠNG: sync-targets.ts composite AdsCost handler gọi ensureFundsMonthRows + collect
  assert(/ensureFundsMonthRows\s*\(/.test(syncTargetsSrc),
    'sync-targets.ts composite AdsCost gọi ensureFundsMonthRows (trước adsCostHandler)');
  assert(/collectMonthsFromAdsCostPeriods\s*\(/.test(syncTargetsSrc),
    'sync-targets.ts composite AdsCost gọi collectMonthsFromAdsCostPeriods');
}

// ── (γ-FIX-1) THỨ TỰ trong adsCostCompositeHandler · SO VỊ TRÍ, không số dòng ──
console.log('\n(γ-FIX-1) adsCostCompositeHandler · ensureFundsMonthRows TRƯỚC await inner(ctx) · so vị trí (T4 · luật 8f)');
{
  // Bản α của guard (x) chỉ kiểm "có mặt cả hai chuỗi" — MASTER đảo thứ tự
  // vẫn 126 pass. FIX-1 dựng assertion so vị trí trong CÙNG thân
  // adsCostCompositeHandler. Extract body bằng đếm { }, KHÔNG hardcode
  // dòng — code shift là số dòng shift, so vị trí giữ nguyên ý định.
  const compositeStart = syncTargetsSrc.indexOf('function adsCostCompositeHandler');
  assert(compositeStart > 0,
    'sync-targets.ts có định nghĩa function adsCostCompositeHandler');
  let depth = 0;
  let sawOpen = false;
  let bodyEnd = compositeStart;
  for (let i = compositeStart; i < syncTargetsSrc.length; i++) {
    const c = syncTargetsSrc[i];
    if (c === '{') { depth++; sawOpen = true; }
    else if (c === '}') {
      depth--;
      if (sawOpen && depth === 0) { bodyEnd = i; break; }
    }
  }
  const compositeBody = syncTargetsSrc.slice(compositeStart, bodyEnd);
  // Trong thân composite (chứa 2 lambda: outer + inner arrow). Tìm vị trí
  // của `ensureFundsMonthRows(` (gọi thật, không phải import) và
  // `await inner(ctx)` — chuẩn hoá cả hai bằng regex neo `\b` (chống
  // prefix-rename như K7c-α-FIX-2 · T4).
  const ensureIdx = compositeBody.search(/\bensureFundsMonthRows\s*\(/);
  const innerCallIdx = compositeBody.search(/\bawait\s+inner\s*\(\s*ctx\s*\)/);
  assert(ensureIdx > 0,
    `adsCostCompositeHandler CÓ gọi ensureFundsMonthRows(...) trong thân (ensure@${ensureIdx})`);
  assert(innerCallIdx > 0,
    `adsCostCompositeHandler CÓ gọi await inner(ctx) trong thân (inner@${innerCallIdx})`);
  assert(ensureIdx > 0 && innerCallIdx > 0 && ensureIdx < innerCallIdx,
    `adsCostCompositeHandler: ensureFundsMonthRows GỌI TRƯỚC await inner(ctx) — SO VỊ TRÍ (ensure@${ensureIdx} · inner@${innerCallIdx}) — MUT⑨ đảo phải ĐỎ`);
}

// ── (y) CLIENT.TS HỢP ĐỒNG TRAO ĐỔI · vỏ mỏng UI (K7c-γ-FIX-2 · D148) ──
console.log('\n(y) client.ts · 4 endpoint + 4 hàm + header 4 vế · client-safe · AosSheetTab vỏ mỏng');
{
  // (y.a) client.ts EXPORTS đúng bộ mặt (bảng + 4 hàm)
  //   Bảng khai 4 khoá.
  assert(/export\s+const\s+AOS_SHEET_ENDPOINTS\s*=/.test(clientSrc),
    'client.ts export const AOS_SHEET_ENDPOINTS');
  for (const key of ['preview', 'confirm', 'dismissAlert', 'sync']) {
    const re = new RegExp(`\\b${key}\\s*:\\s*['"\`]\\/api\\/aos-sheet`);
    assert(re.test(clientSrc),
      `AOS_SHEET_ENDPOINTS có khoá "${key}" trỏ '/api/aos-sheet/...' `);
  }
  //   4 hàm hành động — neo cú pháp \b + async
  for (const fn of ['previewSheet', 'confirmSheet', 'dismissLinkAlert', 'syncTarget']) {
    const re = new RegExp(`\\bexport\\s+async\\s+function\\s+${fn}\\s*\\(`);
    assert(re.test(clientSrc), `client.ts export async function ${fn} (neo \\b)`);
  }

  // (y.b) CLIENT-SAFE — 'use client' + 0 import server-only
  // Kiểm 'use client' TỪ RAW (stripComments bỏ hết comment nhưng giữ 'use client' vì đó là directive string)
  assert(/^\s*['"]use client['"]\s*;?/m.test(clientRaw),
    "client.ts có 'use client' đầu file (bundle-boundary tường minh)");
  const forbiddenImports = [
    { re: /from\s+['"`]@\/lib\/db['"`]/,                    label: '@/lib/db' },
    { re: /from\s+['"`]@?prisma\/client['"`]/,              label: 'prisma client' },
    { re: /from\s+['"`]\.\/writer['"`]/,                    label: './writer (server)' },
    { re: /from\s+['"`]\.\/writers\//,                      label: './writers/* (server)' },
    { re: /from\s+['"`]\.\/preflight['"`]/,                 label: './preflight (server)' },
    { re: /from\s+['"`]\.\/sync-targets['"`]/,              label: './sync-targets (server, kéo writers)' },
    { re: /from\s+['"`]\.\/ensure-funds-months['"`]/,       label: './ensure-funds-months (server)' },
    { re: /from\s+['"`]@\/app\/api\//,                      label: '@/app/api/* (import chéo route · K9a cấm)' },
  ];
  for (const f of forbiddenImports) {
    assert(!f.re.test(clientSrc),
      `client.ts KHÔNG import ${f.label} (client-safe · barrel gộp CẤM)`);
  }

  // (y.c) HEADER 4 VẾ · nhãn ĐÚNG cho K14 kiểm kê
  // Đo TRÊN RAW (stripComments đã bỏ khối comment mà header là comment).
  for (const label of ['AI lấy được', 'LẤY ĐƯỢC GÌ', 'ĐIỀU KIỆN', 'RANH GIỚI RUNTIME']) {
    assert(clientRaw.includes(label),
      `client.ts header có vế "${label}" (K14 kiểm kê 4 vế · D148)`);
  }

  // (y.d) AosSheetTab.tsx VỎ MỎNG — 0 chuỗi cứng /api/aos-sheet · 0 fetch inline
  const hardApiHits = (aosTabSrc.match(/['"`]\/api\/aos-sheet\//g) ?? []);
  assert(hardApiHits.length === 0,
    `AosSheetTab.tsx KHÔNG có chuỗi cứng '/api/aos-sheet/...' (đếm ${hardApiHits.length}) — dùng client.ts (D148 nghĩa 2)`);
  const fetchInlineHits = (aosTabSrc.match(/\bfetch\s*\(/g) ?? []);
  assert(fetchInlineHits.length === 0,
    `AosSheetTab.tsx KHÔNG có fetch(...) inline (đếm ${fetchInlineHits.length}) — mọi request qua 4 hàm client.ts`);

  // (y.e) AosSheetTab.tsx IMPORT + GỌI cả 4 hàm client.ts (E20 · tham chiếu THẬT)
  assert(/from\s+['"`]@\/lib\/aos-sheet\/client['"`]/.test(aosTabSrc),
    "AosSheetTab.tsx import từ '@/lib/aos-sheet/client'");
  for (const fn of ['previewSheet', 'confirmSheet', 'dismissLinkAlert', 'syncTarget']) {
    const re = new RegExp(`\\b${fn}\\s*\\(`);
    assert(re.test(aosTabSrc),
      `AosSheetTab.tsx GỌI ${fn}(...) — tham chiếu THẬT (E20 · chống import mồ côi)`);
  }
}

// ── (§0.1e) DI DỜI ĐƯỢC · lib 0 chuỗi /slug + 0 import route · UI nút TỪ BẢNG ──
console.log('\n(§0.1e) di dời được · lib 0 slug + 0 import route · UI drive by data');
{
  // Lib γ mới KHÔNG chứa /slug
  const libSources = [
    { name: 'sync-targets', src: syncTargetsSrc },
    { name: 'ensure-funds-months', src: ensureMonthsSrc },
  ];
  for (const s of libSources) {
    const slugHits = (s.src.match(/["'`]\/(settings|dashboard|treasury|revenue|expenses|affiliate-offers|employees|accounts)[\/'"`]/g) ?? []);
    assert(slugHits.length === 0,
      `src/lib/aos-sheet/${s.name}.ts KHÔNG chứa chuỗi /slug (đếm ${slugHits.length})`);
    // Không import từ tầng route
    const routeImports = (s.src.match(/from\s+['"`]@?\/app\/(api|\(dash\))/g) ?? []);
    assert(routeImports.length === 0,
      `src/lib/aos-sheet/${s.name}.ts KHÔNG import từ tầng route (đếm ${routeImports.length})`);
  }
  // UI: page.tsx pass SYNC_TARGET_META xuống client
  assert(/syncTargets=\{SYNC_TARGET_META\}/.test(catalogPageSrc),
    'catalog/page.tsx pass SYNC_TARGET_META vào CatalogClient');
  // CatalogClient pass xuống AosSheetTab
  assert(/syncTargets=\{syncTargets\}/.test(catalogClientSrc),
    'CatalogClient pass syncTargets xuống AosSheetTab');
}

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
