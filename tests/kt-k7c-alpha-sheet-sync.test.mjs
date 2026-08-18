// K7c-α · SOURCE-TRUTH GUARD · D106 · D107 · D129c · D131c · D138a/b · D139(c)
//
// Kiểm 9 NHÓM (bộ chọn cho α theo `EXECUTOR §K7c-α`):
//   (a) auth: MỘT factory · scope tường minh · CẤM default JSON · CẤM log
//   (b) writer nhận workspaceId — CẤM nhận sheetId từ tham số ngoài
//   (c) dấu vân tay ĐỌC-SO TRƯỚC mỗi lần ghi (writer.ts gọi readFingerprint
//       TRƯỚC khi handler chạy) — 0 nhánh ghi nào bỏ qua
//   (d) migration UNIQUE trên `sheetId` (DB-level)
//   (e) advisory lock Postgres + release-in-finally + idempotent-by-key
//   (k) fingerprint qua `developerMetadata` (KHÔNG ô/cột/sheet mới) — luôn có
//       fallback NOTE nếu Google từ chối, và KHÔNG tạo cột kỹ thuật
//   (o) preflight kiểm ĐỦ CHỖ (formulaLastRow + totalRangeLastRow) — cả hai
//       ngưỡng D138a phải được đọc, không mở rộng được ⇒ DỪNG + báo
//   (n-Funds) 0 đường ghi chạm cột `Phí` (E) và `TT VNĐ` (G) của Funds —
//       công thức của sheet (D138b · đảo D130 luật 15)
//   (m) di dời được (§0.1e · D133b): lib 0 chuỗi /slug · 0 import từ tầng route
//
// ≥4 CẶP ĐỘT BIẾN 2 CHIỀU (E13 · người ship chạy + dán RAW ở ship report):
//   [μ1] Nới scope 'read' → 'write' cho consumer sheets-sync.ts ⇒ (a) ĐỎ
//   [μ2] Bỏ readFingerprint() trong writer.ts ⇒ (c) ĐỎ
//   [μ3] Ghi thẳng vào cột E (Funds) trong writers/funds.ts ⇒ (n) ĐỎ
//   [μ4] Bỏ pg_try_advisory_lock trong writer.ts ⇒ (e) ĐỎ
//   [μ5] Thêm chuỗi '/settings/catalog' vào lib file ⇒ (m) ĐỎ (âm)
//   [μ6] Bỏ measureFundsThresholds trong writers/funds.ts ⇒ (o) ĐỎ

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

const AUTH             = join(SRC, 'lib', 'aos-sheet', 'auth.ts');
const FINGERPRINT      = join(SRC, 'lib', 'aos-sheet', 'fingerprint.ts');
const PREFLIGHT        = join(SRC, 'lib', 'aos-sheet', 'preflight.ts');
const WRITER           = join(SRC, 'lib', 'aos-sheet', 'writer.ts');
const WRITER_FUNDS     = join(SRC, 'lib', 'aos-sheet', 'writers', 'funds.ts');
const SHEETS_SYNC      = join(SRC, 'lib', 'sheets-sync.ts');
const ROUTE_PREVIEW    = join(SRC, 'app', 'api', 'aos-sheet', 'preview', 'route.ts');
const ROUTE_CONFIRM    = join(SRC, 'app', 'api', 'aos-sheet', 'confirm', 'route.ts');
// K7c-γ · MỘT CỬA SYNC — route `sync-funds` bị thay bằng dynamic route
// `sync/[target]` đọc bảng `SYNC_TARGETS` (D133b · §0.1e luật 2 · RULE-3).
// Guard này vẫn kiểm cùng bất biến "route KHÔNG truyền sheetId từ ngoài
// vào writeToSheet" — chỉ đổi đường dẫn nguồn.
const ROUTE_SYNC_DYNAMIC = join(SRC, 'app', 'api', 'aos-sheet', 'sync', '[target]', 'route.ts');
const CATALOG_TABS     = join(SRC, 'app', '(dash)', 'settings', 'catalog', 'tabs.ts');
const CATALOG_CLIENT   = join(SRC, 'app', '(dash)', 'settings', 'catalog', 'CatalogClient.tsx');
const AOS_SHEET_TAB    = join(SRC, 'app', '(dash)', 'settings', 'catalog', 'AosSheetTab.tsx');
const MIGRATION_SQL    = join(ROOT, 'prisma', 'migrations', '20260818000000_kt_k7c_workspace_sheet_link', 'migration.sql');
const SCHEMA           = join(ROOT, 'prisma', 'schema.prisma');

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

console.log('\n▶ kt/K7c-α · AOS Sheet foundation + writer Funds · source-truth guard');

// Files sanity — tất cả phải tồn tại.
for (const f of [AUTH, FINGERPRINT, PREFLIGHT, WRITER, WRITER_FUNDS, SHEETS_SYNC,
                 ROUTE_PREVIEW, ROUTE_CONFIRM, ROUTE_SYNC_DYNAMIC,
                 CATALOG_TABS, CATALOG_CLIENT, AOS_SHEET_TAB, MIGRATION_SQL, SCHEMA]) {
  assert(existsSync(f), `file tồn tại: ${f.replace(ROOT, '')}`);
}

const authSrc          = stripComments(readFileSync(AUTH, 'utf8'));
const fingerprintSrc   = stripComments(readFileSync(FINGERPRINT, 'utf8'));
const preflightSrc     = stripComments(readFileSync(PREFLIGHT, 'utf8'));
const writerSrc        = stripComments(readFileSync(WRITER, 'utf8'));
const writerFundsRaw   = readFileSync(WRITER_FUNDS, 'utf8');
const writerFundsSrc   = stripComments(writerFundsRaw);
const sheetsSyncSrc    = stripComments(readFileSync(SHEETS_SYNC, 'utf8'));
const routePreviewSrc  = stripComments(readFileSync(ROUTE_PREVIEW, 'utf8'));
const routeConfirmSrc  = stripComments(readFileSync(ROUTE_CONFIRM, 'utf8'));
const routeSyncSrc     = stripComments(readFileSync(ROUTE_SYNC_DYNAMIC, 'utf8'));
const catalogTabsSrc   = stripComments(readFileSync(CATALOG_TABS, 'utf8'));
const catalogClientSrc = stripComments(readFileSync(CATALOG_CLIENT, 'utf8'));
const aosSheetTabSrc   = stripComments(readFileSync(AOS_SHEET_TAB, 'utf8'));
const migrationSql     = readFileSync(MIGRATION_SQL, 'utf8');
const schemaSrc        = readFileSync(SCHEMA, 'utf8');

// ── (a) · AUTH FACTORY ──────────────────────────────────────────────────
console.log('\n(a) auth factory 2-scope · CẤM default JSON · CẤM log');
{
  // Chỉ MỘT export getSheetsClient trong aos-sheet/auth.ts
  const exportMatches = authSrc.match(/export\s+function\s+getSheetsClient/g) ?? [];
  assert(exportMatches.length === 1, `aos-sheet/auth.ts export getSheetsClient duy nhất (đếm ${exportMatches.length})`);
  // Scope tường minh: có 2 URL scope
  assert(/spreadsheets\.readonly/.test(authSrc), 'auth.ts có scope readonly');
  assert(/'https:\/\/www\.googleapis\.com\/auth\/spreadsheets'/.test(authSrc), 'auth.ts có scope write (full)');
  // CẤM default JSON trong code
  assert(!/GOOGLE_SERVICE_ACCOUNT_JSON\s*\|\|\s*['"`]\{/.test(authSrc), 'auth.ts KHÔNG default JSON literal');
  // CẤM log nội dung khoá
  assert(!/console\.(log|info|warn|error)[\s\S]{0,80}(saJson|credentials|GOOGLE_SERVICE_ACCOUNT_JSON)/.test(authSrc),
    'auth.ts KHÔNG log nội dung khoá SA');
  // Consumer sheets-sync.ts dùng scope 'read' — KHÔNG 'write'
  assert(/getSheetsClientFactory\('read'\)/.test(sheetsSyncSrc),
    "sheets-sync.ts consumer gọi factory với scope 'read'");
  assert(!/getSheetsClientFactory\('write'\)/.test(sheetsSyncSrc),
    "sheets-sync.ts KHÔNG gọi factory với scope 'write'");
  // KHÔNG import trực tiếp `google.auth` ngoài factory — chỉ 1 nơi khai
  const googleAuthImports = (authSrc.match(/google\.auth\.GoogleAuth/g) ?? []).length;
  assert(googleAuthImports === 1, `chỉ MỘT nơi tạo GoogleAuth (đếm ${googleAuthImports} trong auth.ts)`);
  assert(!/google\.auth\.GoogleAuth/.test(sheetsSyncSrc), 'sheets-sync.ts KHÔNG tự tạo GoogleAuth');
}

// ── (b) · MỘT CỬA GHI · CẤM sheetId từ ngoài ────────────────────────────
console.log('\n(b) một-cửa-ghi nhận workspaceId · CẤM sheetId ngoài');
{
  // writeToSheet nhận opts với workspaceId, KHÔNG có spreadsheetId trong signature
  assert(/writeToSheet\([^)]*opts:\s*WriteOptions/.test(writerSrc)
      || /export\s+async\s+function\s+writeToSheet\(opts:\s*WriteOptions/.test(writerSrc),
    'writer.ts exports writeToSheet(opts: WriteOptions)');
  // WriteOptions KHÔNG có sheetId/spreadsheetId
  const optsMatch = writerSrc.match(/export\s+type\s+WriteOptions\s*=\s*\{[\s\S]*?\};/);
  assert(optsMatch != null, 'WriteOptions type tồn tại');
  if (optsMatch) {
    assert(!/sheetId|spreadsheetId/.test(optsMatch[0]),
      'WriteOptions KHÔNG có field sheetId/spreadsheetId');
    assert(/workspaceId\s*:\s*number/.test(optsMatch[0]),
      'WriteOptions CÓ field workspaceId: number');
  }
  // routes gọi writeToSheet chỉ với workspaceId — KHÔNG tự truyền sheetId
  assert(!/writeToSheet\([^)]*sheetId/.test(routeSyncSrc),
    'sync/[target] route KHÔNG truyền sheetId vào writeToSheet');
  // Cách LKCRM tra sheetId: từ Workspace.sheetId qua Prisma
  assert(/prisma\.workspace\.findUnique/.test(writerSrc),
    'writer.ts tra sheetId từ prisma.workspace (không nhận ngoài)');
}

// ── (c) · DẤU VÂN TAY ĐỌC-SO TRƯỚC GHI ──────────────────────────────────
console.log('\n(c) dấu vân tay đọc-so TRƯỚC mỗi lần ghi');
{
  // writer.ts phải gọi readFingerprint TRƯỚC opts.handler.
  // FIX-2: neo cú pháp bằng \b (word boundary) — indexOf('name(') là SUBSTRING
  // ⇒ đột biến prefix-rename (MUTATED_readFingerprint(...)) vẫn qua vì chứa
  // readFingerprint( là substring. `.search(/\bname\s*\(/)` chống prefix-rename.
  const readFpIdx = writerSrc.search(/\breadFingerprint\s*\(/);
  const handlerIdx = writerSrc.search(/\bopts\.handler\s*\(/);
  assert(readFpIdx > 0 && handlerIdx > 0 && readFpIdx < handlerIdx,
    'writer.ts gọi readFingerprint TRƯỚC opts.handler(ctx) — vị trí, không phải sự hiện diện');
  // Không match → throw, không tiếp tục
  assert(/fp\.status\s*!==\s*['"]match['"]/.test(writerSrc),
    'writer.ts throw nếu fingerprint không match');
  // 0 nhánh ghi bypass fingerprint — không có `if (skipFingerprint)` gì cả
  assert(!/skipFingerprint|bypassFingerprint|noFingerprint/i.test(writerSrc),
    'writer.ts KHÔNG có nhánh skip fingerprint');
}

// ── (d) · UNIQUE sheetId ở DB ───────────────────────────────────────────
console.log('\n(d) migration + schema · UNIQUE sheetId');
{
  assert(/ADD COLUMN\s+"sheetId"\s+TEXT/i.test(migrationSql),
    'migration THÊM cột sheetId TEXT');
  assert(/CREATE UNIQUE INDEX\s+"Workspace_sheetId_key"\s+ON\s+"Workspace"\("sheetId"\)/i.test(migrationSql),
    'migration TẠO UNIQUE index Workspace_sheetId_key');
  assert(/sheetId\s+String\?\s+@unique/.test(schemaSrc),
    'schema.prisma Workspace.sheetId String? @unique');
  assert(/sheetLinkChangedAt\s+DateTime\?/.test(schemaSrc),
    'schema.prisma Workspace.sheetLinkChangedAt DateTime?');
  assert(/sheetLinkAlertDismissedAt\s+DateTime\?/.test(schemaSrc),
    'schema.prisma Workspace.sheetLinkAlertDismissedAt DateTime?');
}

// ── (e) · ADVISORY LOCK + IDEMPOTENT-BY-KEY ─────────────────────────────
console.log('\n(e) advisory lock Postgres + idempotent-by-key');
{
  assert(/pg_try_advisory_lock/.test(writerSrc),
    'writer.ts gọi pg_try_advisory_lock (D107 lớp 4)');
  assert(/pg_advisory_unlock/.test(writerSrc),
    'writer.ts release qua pg_advisory_unlock');
  assert(/finally\s*\{[^}]*pg_advisory_unlock/.test(writerSrc),
    'writer.ts release trong finally (không quên khi throw)');
  // Idempotent-by-key trong writers/funds.ts
  assert(/idempotencyKey|existingKeys/.test(writerFundsSrc),
    'writers/funds.ts có khoá idempotent (existingKeys / idempotencyKey)');
  // Khoá gồm cả 5 field (date, accountType, amountSource, rate, status)
  assert(/date.*accountType.*amountSource.*rate.*status/i.test(writerFundsSrc)
      || /accountType[\s\S]{0,200}amountSource[\s\S]{0,200}rateVndPerUnit[\s\S]{0,200}status/.test(writerFundsSrc),
    'idempotency key gồm date+accountType+amountSource+rate+status (D136d)');
}

// ── (k) · FINGERPRINT QUA developerMetadata — KHÔNG chiếm ô/cột/sheet ──
console.log('\n(k) dấu vân tay qua developerMetadata (không ô/cột/sheet mới)');
{
  assert(/developerMetadata/.test(fingerprintSrc),
    'fingerprint.ts dùng developerMetadata (D107 lớp 1 · MASTER sửa D107 → không phải ô ẩn)');
  assert(/createDeveloperMetadata/.test(fingerprintSrc),
    'fingerprint.ts có createDeveloperMetadata (tạo dấu)');
  assert(/developerMetadata\.search/.test(fingerprintSrc),
    'fingerprint.ts có developerMetadata.search (tra dấu)');
  assert(/location:\s*\{\s*spreadsheet:\s*true\s*\}/.test(fingerprintSrc),
    'fingerprint đặt ở SPREADSHEET level (không cell/column/sheet)');
  // Namespace: lkcrm (không projectOS · D136b)
  assert(/lkcrm\.workspaceId/.test(fingerprintSrc),
    'namespace lkcrm.workspaceId (không projectOS)');
  assert(!/metadataKey:\s*['"`]projectOS/.test(fingerprintSrc),
    'KHÔNG dùng namespace projectOS');
  // Fingerprint KHÔNG tạo sheet/column mới
  assert(!/insertSheet|addSheet|insertDimension.*COLUMNS/i.test(fingerprintSrc),
    'fingerprint.ts KHÔNG tạo sheet/column mới');
  // Fingerprint KHÔNG ghi giá trị vào ô — không có values.update, values.append,
  // hay values.batchUpdate. FIX-1 siết: đột biến "đóng dấu bằng ghi Funds!Z1"
  // phải ĐỎ (μ8).
  assert(!/values\.(update|append|batchUpdate)/.test(fingerprintSrc),
    'fingerprint.ts KHÔNG dùng values.* (chỉ developerMetadata) — đóng dấu qua ô là vi phạm D107 lớp 1');
}

// ── (o) · PREFLIGHT ĐỦ CHỖ (hai ngưỡng) ─────────────────────────────────
console.log('\n(o) preflight kiểm ĐỦ CHỖ · hai ngưỡng D138a');
{
  // FIX-2: preflight.ts export TÊN CHÍNH XÁC (neo cú pháp \b + `export function`)
  // chống prefix-rename. Nhãn 'export measureFundsThresholds' phải chứng minh
  // được nó thực sự là export chứ không phải substring trong string literal khác.
  assert(/\bexport\s+(async\s+)?function\s+measureFundsThresholds\s*\(/.test(preflightSrc),
    'preflight.ts export function measureFundsThresholds (neo cú pháp \\b)');
  // ĐỌC formula ranges (E, G) — công thức phủ tới đâu
  assert(/formulaLastRow/.test(preflightSrc),
    'ThresholdReport có formulaLastRow');
  // ĐỌC hàng tổng range (SUM/SUBTOTAL)
  assert(/totalRangeLastRow/.test(preflightSrc),
    'ThresholdReport có totalRangeLastRow');
  // FIX-2: Writer Funds phải GỌI measureFundsThresholds TRƯỚC lần ghi thật.
  // Nhãn 'trước khi ghi' phải chứng minh bằng VỊ TRÍ (indexOf so với lần ghi
  // đầu tiên), không phải sự hiện diện. Bê khuôn (c) :139-142.
  // Neo cú pháp: `\bmeasureFundsThresholds\s*\(` chống prefix-rename
  // (MUTATED_measureFundsThresholds( trước đây vẫn qua vì .test() thấy substring).
  const measureIdx = writerFundsSrc.search(/\bmeasureFundsThresholds\s*\(/);
  // Lần ghi đầu tiên vào SHEET: một trong hai —
  //   sheets.spreadsheets.batchUpdate (copyPaste PASTE_FORMULA cho V5e nới công thức)
  //   sheets.spreadsheets.values.batchUpdate (ghi giá trị dòng)
  //   sheets.spreadsheets.values.update (ghi giá trị ô lẻ — không dùng ở α nhưng đề phòng)
  const writePatterns = [
    /\bsheets\.spreadsheets\.batchUpdate\s*\(/,
    /\bsheets\.spreadsheets\.values\.batchUpdate\s*\(/,
    /\bsheets\.spreadsheets\.values\.update\s*\(/,
  ];
  const writeIdxs = writePatterns
    .map((re) => writerFundsSrc.search(re))
    .filter((i) => i > 0);
  const firstWriteIdx = writeIdxs.length > 0 ? Math.min(...writeIdxs) : -1;
  assert(measureIdx > 0, 'writers/funds.ts có lời gọi measureFundsThresholds (neo cú pháp \\b)');
  assert(firstWriteIdx > 0, 'writers/funds.ts có ít nhất một lần ghi vào sheet (batchUpdate / values.*)');
  assert(measureIdx > 0 && firstWriteIdx > 0 && measureIdx < firstWriteIdx,
    `writers/funds.ts gọi measureFundsThresholds TRƯỚC lần ghi đầu tiên (measure@${measureIdx} · write@${firstWriteIdx})`);
  // Không mở rộng được → DỪNG (throw), không ghi lén
  assert(/formulaLastRow\s*<\s*FUNDS_DATA_START_ROW/.test(writerFundsSrc),
    'writers/funds.ts DỪNG khi không có dòng nào có công thức để copy');
  const hasNarratedStop =
    /report\.warnings\.push\([\s\S]{0,200}(runway|formula|công thức|DỪNG|DỮNG)/iu.test(writerFundsSrc) ||
    /throw new Error\(msg\)/.test(writerFundsSrc);
  assert(hasNarratedStop, 'writers/funds.ts báo rõ khi runway không đủ (warnings.push + throw)');
}

// ── (n-Funds) · 0 ĐƯỜNG GHI CHẠM CỘT E/G CỦA FUNDS ─────────────────────
console.log('\n(n-Funds) 0 đường ghi chạm Phí (E) · TT VNĐ (G) của Funds');
{
  // Không có literal `Funds!E<row>` hay `Funds!G<row>` với vai ghi GIÁ TRỊ.
  // Cho phép Funds!E3, Funds!G3 (SUM formula nới hàng tổng — không phải ghi giá trị).
  // Bắt: `range: 'Funds!E<row!=3>'` hoặc `range: 'Funds!E<r>:E<r>'` với values chứa data.
  const eDataWrite = /range:\s*[`'"]Funds!E(?!3[`'"])[0-9]+[`'"]/;
  const gDataWrite = /range:\s*[`'"]Funds!G(?!3[`'"])[0-9]+[`'"]/;
  assert(!eDataWrite.test(writerFundsSrc),
    'writers/funds.ts KHÔNG ghi range Funds!E<row> ngoài E3 (E là công thức Phí — D138b)');
  assert(!gDataWrite.test(writerFundsSrc),
    'writers/funds.ts KHÔNG ghi range Funds!G<row> ngoài G3 (G là công thức TT VNĐ — D138b)');
  // Range ghi values dùng A:D + F + H:K (bỏ E và G)
  assert(/Funds!A\$?\d+:D\$?\d+/.test(writerFundsSrc) || /Funds!A\$\{[^}]*\}:D\$\{[^}]*\}/.test(writerFundsSrc),
    'writers/funds.ts ghi range A-D (không bao E)');
  assert(/Funds!H\$?\d+:K\$?\d+/.test(writerFundsSrc) || /Funds!H\$\{[^}]*\}:K\$\{[^}]*\}/.test(writerFundsSrc),
    'writers/funds.ts ghi range H-K (không bao G)');
  // Nếu có Funds!E3 hoặc Funds!G3 thì PHẢI là SUM/SUBTOTAL formula (nới phạm
  // vi tổng), không phải giá trị. Đối xứng E3 ↔ G3 — FIX-1 siết lỗ E3.
  for (const totalCell of ['E3', 'G3']) {
    const re = new RegExp(`Funds!${totalCell}['"\`\\s,]`, 'g');
    const matches = writerFundsSrc.match(re) ?? [];
    if (matches.length > 0) {
      const reFormula = new RegExp(`Funds!${totalCell}['"\`,\\s\\S]{0,80}(=SUM|SUBTOTAL)`);
      assert(reFormula.test(writerFundsSrc),
        `Nếu có ghi Funds!${totalCell}, PHẢI là SUM/SUBTOTAL formula (nới hàng tổng), không phải giá trị`);
    }
  }
  // Chú thích rõ ràng CẤM cột E/G — đọc RAW vì stripComments xoá comment.
  assert(/D138b/.test(writerFundsRaw),
    'writers/funds.ts có ghi chú tham chiếu D138b (nguồn luật CẤM ghi E/G)');
}

// ── (m) · DI DỜI ĐƯỢC ────────────────────────────────────────────────────
console.log('\n(m) di dời được · §0.1e · D133b');
{
  // Lib files KHÔNG chứa chuỗi /slug
  const libFiles = [authSrc, fingerprintSrc, preflightSrc, writerSrc, writerFundsSrc];
  for (const [i, src] of libFiles.entries()) {
    const name = ['auth', 'fingerprint', 'preflight', 'writer', 'writers/funds'][i];
    const slugHits = (src.match(/["'`]\/(settings|dashboard|treasury|revenue|expenses|affiliate-offers|employees|accounts)[\/'"`]/g) ?? []);
    assert(slugHits.length === 0, `lib/aos-sheet/${name}.ts KHÔNG chứa chuỗi /slug (đếm ${slugHits.length})`);
  }
  // Lib KHÔNG import từ tầng route
  for (const [i, src] of libFiles.entries()) {
    const name = ['auth', 'fingerprint', 'preflight', 'writer', 'writers/funds'][i];
    const routeImports = (src.match(/from\s+['"`]@?\/app\/(api|\(dash\))/g) ?? []);
    assert(routeImports.length === 0, `lib/aos-sheet/${name}.ts KHÔNG import từ tầng route (đếm ${routeImports.length})`);
  }
  // Tab 5 là phần tử của CATALOG_TABS, KHÔNG phải nhánh JSX
  assert(/id:\s*['"]aos-sheet['"]/.test(catalogTabsSrc),
    'CATALOG_TABS có entry id="aos-sheet" (dữ liệu, không JSX if)');
  assert(/scope:\s*['"]per-workspace['"]/.test(catalogTabsSrc),
    'tab aos-sheet scope="per-workspace"');
  assert(/minRole:\s*['"]FOUNDER['"]/.test(catalogTabsSrc),
    'tab aos-sheet minRole="FOUNDER" (D102 độc lập)');
  // CatalogClient render bằng equality check (dữ liệu drive)
  assert(/active\?\.id\s*===\s*['"]aos-sheet['"]/.test(catalogClientSrc),
    'CatalogClient render AosSheetTab khi active.id === "aos-sheet"');
}

// ── V4c · Dán link KHÔNG tự bật ghi (route confirm yêu cầu confirmed:true) ─
console.log('\n(V4c) dán link KHÔNG tự bật ghi · confirm cần confirmed:true');
{
  // preview KHÔNG update workspace.sheetId, KHÔNG stampFingerprint
  assert(!/workspace\.update|prisma\.workspace\.update/.test(routePreviewSrc),
    'preview route KHÔNG update Workspace.sheetId');
  assert(!/stampFingerprint\(/.test(routePreviewSrc),
    'preview route KHÔNG đóng dấu vân tay');
  // confirm route yêu cầu confirmed === true
  assert(/body\.confirmed\s*!==\s*true/.test(routeConfirmSrc),
    'confirm route reject nếu confirmed !== true');
  // confirm route stampFingerprint TRƯỚC khi update Workspace — FIX-2 neo cú pháp \b.
  const stampIdx = routeConfirmSrc.search(/\bstampFingerprint\s*\(/);
  const updateIdx = routeConfirmSrc.search(/\bprisma\.workspace\.update\s*\(/);
  assert(stampIdx > 0 && updateIdx > 0 && stampIdx < updateIdx,
    `confirm route stampFingerprint TRƯỚC prisma.workspace.update (stamp@${stampIdx} · update@${updateIdx})`);
  // UI AosSheetTab: sau khi confirmed thì render các nút sync từ bảng khai
  // (K7c-γ V1: từ 1 nút "Sync Funds" của α → N nút render từ SYNC_TARGET_META).
  assert(/confirmed[\s\S]{0,700}syncTargets\.map/.test(aosSheetTabSrc),
    'AosSheetTab render syncTargets.map sau khi confirmed (γ: từ bảng khai)');
}

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
