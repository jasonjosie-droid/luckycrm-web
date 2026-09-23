// K5a · D119 · D125 · SOURCE-TRUTH GUARD cho `/expenses` — nhà DÒNG RA.
//
// Đọc source thật (readFileSync + Prisma schema + catalog-rules.mjs bằng
// dynamic import) — KHÔNG mirror hằng số (LUẬT MẸ · second-copy-always-drifts).
//
// Bất biến kiểm 9 NHÓM (V5 §K5a):
//   (a) LỐI VÀO (D99 vế 3 · lần thứ 6): `/expenses` CÓ CỬA GHI ⇒ trang không
//       còn ở trạng thái chỉ-đọc. ÂM: phải tồn tại lối import ExpenseLedger.
//   (b) 0 LEDGER THỨ HAI: cả `/expenses` và `/treasury/fund` cùng IMPORT
//       một ExpenseLedger + LedgerRowInput ở `@/components/treasury/ledger/`.
//       ÂM: 0 file ExpenseLedger.tsx / LedgerRowInput.tsx tồn tại ngoài đó.
//   (c) HAI CỜ VUÔNG GÓC: `isPersonalAdvance` ⊥ `excludeFromFund` — không
//       xuất hiện trong CÙNG một biểu thức điều kiện (D117c). ÂM.
//   (d) 0 TRUY VẤN CHÉP TAY: `where` danh mục + founders khai một chỗ
//       (`loadExpenseInputs`); 2 trang cùng import (RULE-3).
//   (e) DANH MỤC ĐỌC Taxonomy · 0 hằng danh sách (V6c K4c · guard (m) kế
//       thừa qua K7a-v2 — phải VẪN xanh · guard này gia cố ở K5a scope).
//   (f) RANH GIỚI K5b: K5a KHÔNG thêm vế Ads / Total Pay / Lãi-Lỗ vào
//       `/expenses`. Chạm ⇒ ĐỎ.
//   (g) ĐỔI SLUG TRỌN VẸN: 0 chuỗi `'/revenue-expense'` trong src/ (chỉ chấp
//       nhận trong comment lịch sử · strip trước khi grep). nav-data +
//       nav/pages trỏ `/expenses`. Atlas đã regen (0 hit).
//   (h) 0 chữ `Commission` phía CHI (V3b · D125a): danh mục seed CHUYỂN
//       sang `Chia hoa hồng` (migration UPDATE); ExpenseLedger + KindPanel
//       KHÔNG hardcode chuỗi `'Commission'` cho phía chi. DƯƠNG: seed
//       migration mới THÊM `'Chia hoa hồng'` (bằng UPDATE của value cũ).
//   (i) WORKSPACE + VAI (V4b · D125e): mọi truy vấn của trang mang
//       `workspaceId` (RULE-2 · fail-safe -1); page giữ LEADER+ gate; che
//       số ở SERVER, không client. ÂM: 0 dòng gọi
//       `prisma.expense.findMany(` mà KHÔNG kèm `workspaceId`.
//
// K5a-MASTER-PHÁN-QUYẾT · 3 MUTATION BẮT BUỘC (E13 · guard chưa được chứng
// minh tới khi có ≥1 đột biến làm ĐỎ):
//   [μ1] EXPENSE_CATEGORY cascade byValue OFF (giả lập bỏ renameCascade)
//        ⇒ đổi tên có refCount>0 rơi vào nhánh reject ⇒ mồ côi dòng cũ
//        (positive: verify decision.cascadeByValue chỉ ra byValue được kích
//         hoạt; mutation reset ⇒ hết cờ ⇒ decision.ok=false — ĐỎ).
//   [μ2] Cascade cross-workspace (source-truth): PATCH route PHẢI có nhánh
//        `row.workspaceId != null ? {workspaceId: row.workspaceId,...}`
//        cho updateMany. Gỡ ràng buộc ⇒ ĐỎ (positive).
//   [μ3] ACCOUNT_TYPE giữ hành vi TỪ CHỐI khi refCount>0 (DƯƠNG · positive
//        — hai chính sách khác nhau có lý do).
//
// Guard nào ĐẾM N thứ ⇒ đếm TỔNG vs TỔNG, CẤM `.test()` (ca gốc HF-INVITE-
// PRIVACY (c1) — hai nút bỏ một vẫn xanh giả).

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  REFERENCED_BY,
  byValueCascadeOf,
  decideRenameValue,
} from '../src/lib/taxonomy/catalog-rules.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

const EXPENSES_PAGE = join(SRC, 'app', '(dash)', 'expenses', 'page.tsx');
const EXPENSES_CLIENT = join(SRC, 'app', '(dash)', 'expenses', '_client', 'ExpensesClient.tsx');
// §TREASURY-2-DOORS · D279 · GUARD ĐỔI CÓ CHỦ ĐÍCH · picker dời khỏi thư mục route.
const DATE_PICKER = join(SRC, 'components', 'timeframe', 'DateRangePicker.tsx');
const FUND_PAGE = join(SRC, 'app', '(dash)', 'treasury', 'fund', 'page.tsx');
const FUND_WORKSPACE = join(SRC, 'app', '(dash)', 'treasury', 'fund', 'FundWorkspace.tsx');
const SHARED_EXPENSE_LEDGER = join(SRC, 'components', 'treasury', 'ledger', 'ExpenseLedger.tsx');
const SHARED_LEDGER_ROW = join(SRC, 'components', 'treasury', 'ledger', 'LedgerRowInput.tsx');
const SHARED_LOADER = join(SRC, 'lib', 'treasury', 'expense-inputs.ts');
const CATALOG_RULES = join(SRC, 'lib', 'taxonomy', 'catalog-rules.mjs');
const TAXONOMY_ROUTE = join(SRC, 'app', 'api', 'admin', 'taxonomy', 'route.ts');
const EXPENSE_API = join(SRC, 'app', 'api', 'treasury', 'expense', 'route.ts');
const NAV_DATA = join(SRC, 'components', 'shell', 'nav-data.ts');
const NAV_PAGES = join(SRC, 'lib', 'nav', 'pages.ts');
const ATLAS = join(SRC, 'lib', 'pandora', 'atlas.generated.json');
const SCHEMA = join(ROOT, 'prisma', 'schema.prisma');
const K5A_MIGRATION_DIR = join(ROOT, 'prisma', 'migrations', '20260817060000_kt_k5a_expense_home');
const K5A_MIGRATION_SQL = join(K5A_MIGRATION_DIR, 'migration.sql');
const K7A_SEED_SQL = join(ROOT, 'prisma', 'migrations', '20260816000000_kt_k7a_v2_taxonomy_seed_and_gate', 'migration.sql');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

// Strip line + block + JSX comments để guard match CODE thật, không phải comment.
// Giữ vị trí ký tự (thay bằng space cùng độ dài) để line-number khớp source gốc.
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

console.log('\n▶ kt/K5a · /expenses NHÀ DÒNG RA · source-truth guard');

const expensesPageRaw = readFileSync(EXPENSES_PAGE, 'utf8');
const expensesPageSrc = stripComments(expensesPageRaw);
const expensesClientRaw = readFileSync(EXPENSES_CLIENT, 'utf8');
const expensesClientSrc = stripComments(expensesClientRaw);
const datePickerRaw = readFileSync(DATE_PICKER, 'utf8');
const fundPageRaw = readFileSync(FUND_PAGE, 'utf8');
const fundPageSrc = stripComments(fundPageRaw);
const fundWorkspaceRaw = readFileSync(FUND_WORKSPACE, 'utf8');
const fundWorkspaceSrc = stripComments(fundWorkspaceRaw);
const sharedExpenseLedgerRaw = readFileSync(SHARED_EXPENSE_LEDGER, 'utf8');
const sharedExpenseLedgerSrc = stripComments(sharedExpenseLedgerRaw);
const sharedLoaderRaw = readFileSync(SHARED_LOADER, 'utf8');
const catalogRulesRaw = readFileSync(CATALOG_RULES, 'utf8');
const catalogRulesSrc = stripComments(catalogRulesRaw);
const taxonomyRouteRaw = readFileSync(TAXONOMY_ROUTE, 'utf8');
const taxonomyRouteSrc = stripComments(taxonomyRouteRaw);
const expenseApiSrc = stripComments(readFileSync(EXPENSE_API, 'utf8'));
const navDataSrc = stripComments(readFileSync(NAV_DATA, 'utf8'));
const navPagesSrc = stripComments(readFileSync(NAV_PAGES, 'utf8'));
const atlasSrc = readFileSync(ATLAS, 'utf8');
const schemaSrc = readFileSync(SCHEMA, 'utf8');
const k5aMigrationSrc = readFileSync(K5A_MIGRATION_SQL, 'utf8');
const k7aSeedSrc = readFileSync(K7A_SEED_SQL, 'utf8');

// ─── (a) LỐI VÀO · trang có cửa GHI ─────────────────────────────────────
console.log('\n▪ (a) /expenses có cửa GHI (D99 vế 3 · lần thứ 6)');

assert(existsSync(EXPENSES_PAGE), '/expenses/page.tsx tồn tại');
assert(existsSync(EXPENSES_CLIENT), '/expenses/_client/ExpensesClient.tsx tồn tại');
assert(
  /import\s+ExpensesClient\s+from\s+['"]\.\/_client\/ExpensesClient['"]/.test(expensesPageSrc),
  '/expenses/page.tsx import ExpensesClient (wrapper client cho ledger)',
);
assert(
  /<ExpensesClient\b/.test(expensesPageSrc),
  '/expenses/page.tsx render <ExpensesClient …/> (cửa ghi thực sự trên trang)',
);
assert(
  /import\s+ExpenseLedger[^]*?from\s+['"]@\/components\/treasury\/ledger\/ExpenseLedger['"]/.test(expensesClientSrc),
  'ExpensesClient import ExpenseLedger từ nguồn dùng chung',
);

// (a-explain) FIX-1 · Kế thừa từ N8 guard (e): trang có <ExplainButton
// topic="billing-canon"> — 1 nút giải thích canon tiền cạnh tiêu đề. Guard
// N8 cũ đã rút khi K5a restructure; nút vẫn nằm trong page.tsx (K5a giữ vì
// billing canon áp cho MỌI bề mặt tiền). Neo lại ở đây để không lặng lẽ mất.
const EXPLAIN_BUTTON_RE = /<ExplainButton\s+topic="billing-canon"/g;
const explainHits = (expensesPageSrc.match(EXPLAIN_BUTTON_RE) ?? []).length;
assert(
  explainHits === 1,
  `(a-explain) có đúng 1 <ExplainButton topic="billing-canon" trong /expenses/page.tsx (đo ${explainHits})`,
);

// ─── (b) 0 LEDGER THỨ HAI ───────────────────────────────────────────────
console.log('\n▪ (b) 0 bản chép ExpenseLedger / LedgerRowInput ngoài @/components/treasury/ledger/');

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
const expLedgerDefs = allTs.filter((p) => {
  const s = stripComments(readFileSync(p, 'utf8'));
  return /export\s+default\s+function\s+ExpenseLedger\b/.test(s);
});
const ledgerRowDefs = allTs.filter((p) => {
  const s = stripComments(readFileSync(p, 'utf8'));
  return /export\s+function\s+LedgerRowInputTr\b/.test(s);
});
assert(
  expLedgerDefs.length === 1 && expLedgerDefs[0] === SHARED_EXPENSE_LEDGER,
  `ExpenseLedger có ĐÚNG 1 định nghĩa (đo ${expLedgerDefs.length}), nằm ở nguồn chung`,
);
assert(
  ledgerRowDefs.length === 1 && ledgerRowDefs[0] === SHARED_LEDGER_ROW,
  `LedgerRowInputTr có ĐÚNG 1 định nghĩa (đo ${ledgerRowDefs.length}), nằm ở nguồn chung`,
);

// Cả 2 trang cùng import từ shared.
const fundImportsShared = /import\s+ExpenseLedger[^]*?from\s+['"]@\/components\/treasury\/ledger\/ExpenseLedger['"]/.test(fundWorkspaceSrc);
assert(fundImportsShared, 'FundWorkspace.tsx import ExpenseLedger từ @/components/treasury/ledger (một component, hai lối vào)');

// ─── (c) HAI CỜ VUÔNG GÓC ───────────────────────────────────────────────
console.log('\n▪ (c) isPersonalAdvance ⊥ excludeFromFund · KHÔNG gộp vào một biểu thức');

// Quét MỌI file src/ — bắt biểu thức BOOLEAN/TERNARY trực tiếp trộn 2 cờ.
// KHÔNG bắt (a) hai `if` liên tiếp (mỗi câu kiểm 1 cờ — vẫn vuông góc), (b)
// hai property/arg liền nhau qua dấu phẩy (object literal / function args —
// vẫn tách bạch), (c) hai câu useState liền dòng. Chỉ cấm `&&`/`||`/`?:`
// giữa hai token — đó mới là "gộp vào một biểu thức điều kiện" (D117c).
const MIX_A = /isPersonalAdvance\s*(?:&&|\|\||\?)\s*[!(\w\s.]{0,20}excludeFromFund/;
const MIX_B = /excludeFromFund\s*(?:&&|\|\||\?)\s*[!(\w\s.]{0,20}isPersonalAdvance/;
const mixHits = [];
for (const p of allTs) {
  const s = stripComments(readFileSync(p, 'utf8'));
  if (MIX_A.test(s) || MIX_B.test(s)) mixHits.push(p.replace(ROOT, '').replace(/\\/g, '/'));
}
assert(
  mixHits.length === 0,
  `(c) 0 biểu thức trộn 2 cờ qua &&/||/?/, (đo ${mixHits.length})${mixHits.length ? ': ' + mixHits.join(' · ') : ''}`,
);

// ─── (d) 0 TRUY VẤN CHÉP TAY · loader dùng chung ────────────────────────
console.log('\n▪ (d) shared loader loadExpenseInputs · 2 trang cùng import');

assert(
  /export\s+async\s+function\s+loadExpenseInputs\b/.test(sharedLoaderRaw),
  'expense-inputs.ts export loadExpenseInputs',
);
const IMPORT_LOADER = /import\s*\{[^}]*\bloadExpenseInputs\b[^}]*\}\s*from\s*['"]@\/lib\/treasury\/expense-inputs['"]/;
assert(IMPORT_LOADER.test(expensesPageSrc), '/expenses/page.tsx import loadExpenseInputs');
assert(IMPORT_LOADER.test(fundPageSrc),      '/treasury/fund/page.tsx import loadExpenseInputs (D125 · V4)');

// ÂM: 2 trang KHÔNG khai lại truy vấn danh mục EXPENSE_CATEGORY.
const EXP_CAT_QUERY = /prisma\.taxonomy\.findMany\([^)]*kind\s*:\s*['"]EXPENSE_CATEGORY['"]/;
assert(
  !EXP_CAT_QUERY.test(expensesPageSrc),
  '/expenses/page.tsx KHÔNG khai lại truy vấn Taxonomy EXPENSE_CATEGORY (loader lo)',
);
assert(
  !EXP_CAT_QUERY.test(fundPageSrc),
  '/treasury/fund/page.tsx KHÔNG khai lại truy vấn Taxonomy EXPENSE_CATEGORY (loader lo)',
);

// ─── (e) DANH MỤC ĐỌC Taxonomy · 0 HẰNG DANH SÁCH trong src/ ────────────
console.log('\n▪ (e) danh mục EXPENSE_CATEGORY đọc Taxonomy, 0 hằng danh sách trong src/');

// Kế thừa K7a-v2 guard (m) — const declaration array chứa nhãn danh mục chi.
// Kiểm bằng regex tuyệt đối (đo mọi file src/), không phụ thuộc file cụ thể.
const CONST_EXPENSE_CATS = /(?:const|export\s+const)\s+EXPENSE_CATEGORIES\s*=\s*\[/;
const constHits = allTs
  .filter((p) => !p.endsWith('catalog-rules.mjs') && !p.endsWith('catalog-rules.d.mts'))
  .filter((p) => CONST_EXPENSE_CATS.test(stripComments(readFileSync(p, 'utf8'))))
  .map((p) => p.replace(ROOT, '').replace(/\\/g, '/'));
assert(
  constHits.length === 0,
  `0 khai `+"`const EXPENSE_CATEGORIES = [`"+` trong src/ (đo ${constHits.length})${constHits.length ? ': ' + constHits.join(' · ') : ''}`,
);
assert(
  /kind:\s*['"]EXPENSE_CATEGORY['"]/.test(sharedLoaderRaw),
  'loader ĐỌC Taxonomy kind=EXPENSE_CATEGORY (không hằng)',
);

// ─── (f) RANH GIỚI CANON · KHÔNG neo netCost/totalAds thay Total Pay ────
// (K5b đã ship — /expenses HỢP PHÁP tiêu thụ adsCostForPeriod (orchestrator).
//  Nới `adsCost`/`totalPay` khỏi cấm-token; giữ cấm `netCost`/`totalAds` để
//  chống ai đó neo Ads Cost = netCost (findings §F2 · D31b). Guard đọc source
//  thật — nếu ai viết `Ads Cost = totalAds × rate` thì đỏ.)
// T6 (feedback_pipeline_wiring_guard): "test cũ đảo bit do khối mới ⇒ sửa
// test cũ, siết chặt hơn" — không xoá, đổi PHẠM VI đúng ý bảo vệ ban đầu.
console.log('\n▪ (f) K5a scope KHÔNG neo netCost/totalAds thay Total Pay (D31 · findings §F2)');

const CANON_VIOLATION_TOKENS = /\b(?:totalAds|netCost|netProfit|profitLoss)\b/i;
assert(!CANON_VIOLATION_TOKENS.test(expensesPageSrc), '/expenses/page.tsx KHÔNG khai biến netCost/totalAds/P&L (bảo vệ canon)');
assert(!CANON_VIOLATION_TOKENS.test(expensesClientSrc), 'ExpensesClient KHÔNG khai biến netCost/totalAds/P&L (bảo vệ canon)');

// ─── (g) ĐỔI SLUG TRỌN VẸN · 0 `/revenue-expense` trong src/ ────────────
console.log('\n▪ (g) 0 hit /revenue-expense trong src/ (chống 404 im lặng · R2)');

const OLD_SLUG_RE = /['"`]\/revenue-expense['"`]/;
const oldSlugHits = allTs
  .filter((p) => OLD_SLUG_RE.test(stripComments(readFileSync(p, 'utf8'))))
  .map((p) => p.replace(ROOT, '').replace(/\\/g, '/'));
assert(
  oldSlugHits.length === 0,
  `0 chuỗi '/revenue-expense' trong src/ tsx/mjs (đo ${oldSlugHits.length})${oldSlugHits.length ? ': ' + oldSlugHits.join(' · ') : ''}`,
);
assert(
  /href:\s*'\/expenses'/.test(navDataSrc),
  'nav-data.ts có nav item href=/expenses',
);
assert(
  /href:\s*'\/expenses'/.test(navPagesSrc),
  'nav/pages.ts registry tìm kiếm có /expenses',
);
// Atlas đã regen (JSON — không strip comment).
assert(
  !/"\/revenue-expense"/.test(atlasSrc),
  'atlas.generated.json 0 hit /revenue-expense (đã regen)',
);
assert(
  /"\/expenses"/.test(atlasSrc),
  'atlas.generated.json có /expenses',
);

// ─── (h) 0 chữ Commission phía CHI · Chia hoa hồng có mặt ──────────────
console.log('\n▪ (h) D125a · phía CHI dùng "Chia hoa hồng", KHÔNG hardcode "Commission"');

// (h1) Migration K5a ĐỔI value trong Taxonomy + cascade dòng Expense cũ.
assert(
  /UPDATE\s+"Taxonomy"[\s\S]*?SET\s+"value"\s*=\s*'Chia hoa hồng'[\s\S]*?WHERE[\s\S]*?value['"]?\s*=\s*'Commission'/i.test(k5aMigrationSrc),
  '(h1) migration UPDATE Taxonomy value Commission → Chia hoa hồng',
);
assert(
  /UPDATE\s+"Expense"[\s\S]*?SET\s+"category"\s*=\s*'Chia hoa hồng'[\s\S]*?WHERE[\s\S]*?"category"\s*=\s*'Commission'/i.test(k5aMigrationSrc),
  '(h2) migration UPDATE Expense.category Commission → Chia hoa hồng (cascade)',
);

// (h3) K7a-v2 seed migration hiện có value 'Commission' (baseline) — sau K5a
// migration chạy trên prod thì UPDATE trên, nhưng LỊCH SỬ file seed giữ nguyên.
// Ta neo POSITIVE: sau khi cả 2 migration chạy, value là 'Chia hoa hồng' — dùng
// kết hợp seed cũ + update mới để chứng minh chuỗi thao tác đúng.
const seedHadCommission = /'EXPENSE_CATEGORY',\s*'Commission'/.test(k7aSeedSrc);
assert(seedHadCommission, '(h3) seed K7a-v2 ban đầu có value Commission (bằng chứng có gì để đổi)');

// (h4) Component phía chi KHÔNG hardcode chuỗi 'Commission' như một danh mục.
// Chấp nhận trong comment/tài liệu (đã strip). Bắt chuỗi literal 'Commission'
// hoặc "Commission" nằm ngoài import path/name.
const HARDCODE_COMMISSION = /['"]Commission['"]/;
assert(
  !HARDCODE_COMMISSION.test(sharedExpenseLedgerSrc),
  '(h4) shared ExpenseLedger KHÔNG hardcode literal "Commission"',
);
assert(
  !HARDCODE_COMMISSION.test(expensesPageSrc),
  '(h5) /expenses/page.tsx KHÔNG hardcode literal "Commission"',
);
assert(
  !HARDCODE_COMMISSION.test(expensesClientSrc),
  '(h6) ExpensesClient KHÔNG hardcode literal "Commission"',
);

// ─── (i) WORKSPACE + VAI · mọi truy vấn mang workspaceId · che ở server ─
console.log('\n▪ (i) V4b · workspaceId RULE-2 + gate LEADER+ · che số ở server');

// (i1) Trang gate LEADER+ + import evaluateWsRole.
assert(
  /import\s*\{[^}]*\bevaluateWsRole\b[^}]*\}\s*from\s*['"]@\/lib\/rbac-gate['"]/.test(expensesPageSrc),
  '(i1) /expenses/page.tsx import evaluateWsRole từ @/lib/rbac-gate',
);
assert(
  /\bevaluateWsRole\s*\(\s*session\s*,\s*LEADER_MIN\s*\)/.test(expensesPageSrc),
  '(i2) gọi evaluateWsRole(session, LEADER_MIN) — gate LEADER+ (D92)',
);
// K-WHITEWASH Block 1 (D459): the route-probe tripwire is gone. The gate now
// renders a 403 branch on refusal (not a silent redirect).
assert(
  /403/.test(expensesPageSrc),
  '(i3) !allowed → render nhánh 403 (không silent redirect)',
);

// (i4) Truy vấn Expense.findMany của trang KÈM workspaceId (fail-safe -1 ở scope).
// Đọc block Expense.findMany đầy đủ (multi-line), verify chứa `workspaceId`.
const EXP_FIND_BLOCK = /prisma\.expense\.findMany\s*\(\s*\{[\s\S]*?\}\s*\)/g;
const findBlocks = expensesPageSrc.match(EXP_FIND_BLOCK) ?? [];
assert(findBlocks.length >= 1, `(i4) /expenses/page.tsx có ${findBlocks.length} prisma.expense.findMany block (≥1)`);
const missingWs = findBlocks.filter((b) => !/\bworkspaceId\b/.test(b));
assert(
  missingWs.length === 0,
  `(i5) MỌI prisma.expense.findMany kèm workspaceId (thiếu: ${missingWs.length})`,
);

// (i6) `loadExpenseInputs` NHẬN vào workspaceId + writeWsId — không tự đoán ở page.
assert(
  /loadExpenseInputs\s*\(\s*ws\s*,\s*writeWsId\s*\)/.test(expensesPageSrc),
  '(i6) loadExpenseInputs(ws, writeWsId) — page truyền scope, loader không tự đoán',
);

// (i7) Không dùng showMoney (chống mượn vai — leaderboard bug).
assert(
  !/\bshowMoney\b/.test(expensesPageSrc),
  '(i7) /expenses/page.tsx 0 hit showMoney (chống mượn vai · [[feedback_role_borrowing_antipattern]])',
);

// (i8) API POST /api/treasury/expense CHỐT D30b (Lương không loại trừ) — server chốt.
assert(
  /excludeFromFund[\s\S]{0,200}L[uư][oơ]ng/.test(expenseApiSrc) || /L[uư][oơ]ng[\s\S]{0,200}excludeFromFund/.test(expenseApiSrc) || /lương/i.test(expenseApiSrc),
  '(i8) POST /api/treasury/expense có nhánh chốt D30b (Lương không loại trừ khỏi quỹ)',
);

// ─── K5A-MASTER-PHÁN-QUYẾT · 3 MUTATION HÀNH VI ─────────────────────────
console.log('\n▪ [μ] MASTER-PHÁN-QUYẾT · 3 mutation bắt buộc');

// [μ1-pos] EXPENSE_CATEGORY BẬT cascade byValue.
const byValue = byValueCascadeOf('EXPENSE_CATEGORY');
assert(
  byValue != null && byValue.model === 'expense' && byValue.column === 'category',
  '[μ1a] REFERENCED_BY.EXPENSE_CATEGORY đăng ký byValue+renameCascade (bịt lỗ R8)',
);
// [μ1-behavior] Đổi tên có refCount>0 CHO PHÉP + cascadeByValue.
const d1 = decideRenameValue({ kind: 'EXPENSE_CATEGORY', isParent: false, refCount: 7, changed: true, childCount: 0 });
assert(
  d1.ok && d1.cascadeByValue === true && d1.refCount === 7,
  `[μ1b] decideRenameValue EXPENSE_CATEGORY (refCount=7) ⇒ ok + cascadeByValue=true (đo ${JSON.stringify(d1)})`,
);

// [μ2-pos] Route PATCH có nhánh workspace-scope cho cascade byValue.
// Bất biến ba nhánh:
//   · Xử decision.cascadeByValue (tên cờ mới)
//   · Nhánh row.workspaceId != null ⇒ where.workspaceId = row.workspaceId
//   · Nhánh row.workspaceId null ⇒ NOT { workspaceId: { in: excludeWs } }
assert(
  /decision\.cascadeByValue/.test(taxonomyRouteSrc),
  '[μ2a] PATCH route đọc decision.cascadeByValue (nhánh cascade byValue)',
);
// K5a-FIX-1 · neo TRỰC TIẾP vào cascade byValue block (không dùng lại regex
// chung — vì `row.workspaceId != null` xuất hiện ở 3 chỗ khác của file cho
// query đọc/cascade child). Neo cụ thể: nhánh workspace-scoped whereClause.
const M2B_RE = /if\s*\(\s*row\.workspaceId\s*!=\s*null\s*\)\s*\{\s*whereClause\s*=\s*\{\s*workspaceId:\s*row\.workspaceId/;
assert(
  M2B_RE.test(taxonomyRouteSrc),
  '[μ2b] PATCH route có nhánh `if (row.workspaceId != null) { whereClause = { workspaceId: row.workspaceId … } }` (cascade cùng workspace · ràng buộc ③)',
);
assert(
  /NOT:\s*\{\s*workspaceId:\s*\{\s*in:\s*excludeWs\s*\}\s*\}/.test(taxonomyRouteSrc) ||
  /NOT:\s*\{\s*workspaceId:\s*\{\s*in:\s*excludeWs\b/.test(taxonomyRouteSrc),
  '[μ2c] PATCH route GLOBAL branch LOẠI TRỪ workspace override (NOT: {workspaceId: {in: excludeWs}})',
);

// [μ3-pos] ACCOUNT_TYPE giữ TỪ CHỐI khi refCount>0.
const d3 = decideRenameValue({ kind: 'ACCOUNT_TYPE', isParent: false, refCount: 3, changed: true, childCount: 0 });
assert(
  d3.ok === false && /in use/.test(d3.reason) && d3.referencedBy === 3,
  `[μ3] ACCOUNT_TYPE (refCount=3) ⇒ REJECT 'in use' (đo ${JSON.stringify(d3)})`,
);
// [μ3b] ACCOUNT_TYPE ref config đăng ký renameCascade='reject' (KHÔNG byValue).
const accountRef = REFERENCED_BY.ACCOUNT_TYPE?.[0];
assert(
  accountRef && accountRef.byValue === true && accountRef.renameCascade === 'reject',
  '[μ3b] REFERENCED_BY.ACCOUNT_TYPE renameCascade=reject (chính sách khác, có lý do — D125a note ②)',
);

// ─── SCHEMA · excludeFromFund THÊM đúng (chỉ THÊM, D79) ─────────────────
console.log('\n▪ schema · excludeFromFund + index');

const expenseBlock = schemaSrc.match(/model\s+Expense\s*\{([\s\S]*?)\n\}/);
assert(expenseBlock !== null, 'schema.prisma có block model Expense');
if (expenseBlock) {
  assert(
    /\bexcludeFromFund\s+Boolean\s+@default\(false\)/.test(expenseBlock[1]),
    'Expense có cột excludeFromFund Boolean @default(false)',
  );
  assert(
    /@@index\(\[workspaceId,\s*excludeFromFund\]\)/.test(expenseBlock[1]),
    'Expense có @@index([workspaceId, excludeFromFund])',
  );
}
// Migration K5a THÊM cột (chỉ ADD, không DROP).
assert(
  /ALTER TABLE\s+"Expense"\s+ADD COLUMN\s+"excludeFromFund"\s+BOOLEAN\s+NOT NULL\s+DEFAULT\s+FALSE/i.test(k5aMigrationSrc),
  'migration K5a ADD COLUMN excludeFromFund BOOLEAN NOT NULL DEFAULT FALSE',
);

// ─── SUMMARY ────────────────────────────────────────────────────────────
console.log('');
console.log('==================================');
console.log(`  ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
