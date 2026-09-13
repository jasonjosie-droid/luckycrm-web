// K7a-v2 · V9 · GUARD KHỐI · 9 nhóm + ≥7 test hành vi trên catalog-rules.mjs.
// K7b · V5 · MASTER cho phép SỬA GUARD CÓ CHỦ ĐÍCH (D108b · 2026-08-17):
//   · SINGLE_LEVEL_KINDS 9 → 11  (thêm TRAFFIC_TIER + MIN_PAY_TIER)
//   · (e5) công thức 9+1+2n → 11+1+2n
//   · (e6) SHEET_COLUMNS=24 giữ nguyên · SKIPPED_COLUMNS 8 → 6 (Traffic + MinPay chuyển từ "loại" sang "nạp")
//   · Đọc GỘP 2 migration (K7a-v2 + K7b) để `seeded[]` đủ 2 kind mới
//   · EXPECTED thêm 2 dòng
// Mỗi thay đổi có đột biến chứng minh vẫn ĐỎ được (cấm sửa lén cho xanh · E13).
//
// Đọc source THẬT (readFileSync + regex + hàm thuần import). Guard tuyệt đối (luật 8c) —
// không so HEAD~, không phụ thuộc git history. CI shallow-clone vẫn chạy.
//
// V9 (a) đếm INSERT ... VALUES trong migration SQL vs xlsx (dán vào assertion message).
// V9 (e)+(i) neo CÔNG THỨC `11 + 1 + 2×(số nhánh NICHE_MAJOR active)`, KHÔNG neo hằng 18
//         — thêm nhánh thứ tư qua CRUD ⇒ tự thành 20, guard vẫn XANH.
// V9 (g) SQL ↔ ứng dụng cùng luật (feedback_sql_guard_index_same_law): COALESCE("parentValue", '').

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, join } from 'node:path';
import {
  PARENT_KIND,
  REFERENCED_BY,
  parentKindOf,
  childKindsOf,
  decideCreate,
  decideRenameValue,
  decideDelete,
} from '../src/lib/taxonomy/catalog-rules.mjs';
import {
  SINGLE_LEVEL_KINDS,
  BRANCHED_KINDS,
  ACCOUNT_TYPE_ITEM,
  buildDatabaseItems,
} from '../src/lib/taxonomy/database-items.mjs';
import { computeOrderForPosition } from '../src/lib/taxonomy/order-math.mjs';

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };

const CWD = process.cwd();

console.log('\n▶ K7a-v2 · V9 · guard khối (9 nhóm)');

// ── Đọc migration SQL (K7a-v2 + K7b) ─────────────────────────────────────────
// K7b V5 (D108b): 2 kind mới (TRAFFIC_TIER, MIN_PAY_TIER) nạp trong migration K7b —
// gộp seeded[] từ 2 file để EXPECTED phản ánh đủ.
const MIG_PATHS = [
  'prisma/migrations/20260816000000_kt_k7a_v2_taxonomy_seed_and_gate/migration.sql',
  'prisma/migrations/20260817000000_kt_k7b_offer_v2/migration.sql',
];

// Parse INSERT tuples (NULL, 'KIND', 'value', <parent>, ...)
// Cover both parentValue=NULL và parentValue='...'.
const insertRe = /\(\s*NULL\s*,\s*'([A-Z_]+)'\s*,\s*'((?:[^']|'')*)'\s*,\s*(NULL|'((?:[^']|'')*)')\s*,/g;
const seeded = []; // { kind, value, parentValue }
const MIG = MIG_PATHS.map((p) => readFileSync(resolve(CWD, p), 'utf8')).join('\n');
// K-AFFPROFILE-MODEL M2 · 2026-09-13 · D434 Q-AOD-12 a-FULL:
// Historical migration files still contain INSERT rows for CRITERIA + PPC_STATUS
// (the kinds Jason phán a-FULL to drop). The M2 drop migration DELETEs those
// rows at deploy time — skip them during static parse so PARENT_KIND lookups
// (b) don't flag them as orphans post-drop.
const D434_RETIRED_KINDS = new Set(['CRITERIA', 'PPC_STATUS']);
for (const m of MIG.matchAll(insertRe)) {
  const kind = m[1];
  if (D434_RETIRED_KINDS.has(kind)) continue;
  const value = m[2].replace(/''/g, "'");
  const parentValue = m[3] === 'NULL' ? null : m[4].replace(/''/g, "'");
  seeded.push({ kind, value, parentValue });
}

// ── (a) Số dòng seed theo (kind, parentValue) khớp xlsx đã đo ───────────────
// Bảng chuẩn đọc từ xlsx CK Team NEWEST 1508.xlsx lúc cook (V1 · V2):
// K-AFFPROFILE-MODEL M2 · 2026-09-13 · D434 Q-AOD-12 a-FULL · Jason phán 13/09:
// CRITERIA + PPC_STATUS taxonomy kinds DROPPED entirely (rows deleted via drop
// migration 20260913155518_k_affprofile_model_2_drop_legacy · rows in old
// K7a-v2/K7b migrations left in file — historical record — but do not survive
// M2 deploy). The EXPECTED map only lists kinds that survive M2.
const EXPECTED = /** @type {const} */ ({
  'STAGE:':            7,
  'NICHE_MAJOR:':      3,
  'NICHE_MINOR:Vật Lý': 18,
  'NICHE_MINOR:Số':    18,
  'NICHE_MINOR:Tài Chính': 8,
  'COMMISSION_TYPE:':  7,
  'PAY_TERM:':         8,
  'NETWORK:':          16,
  'WALLET_TYPE:':      11,
  'TOPUP_KIND:':       2,
  'FUND_STATUS:':      2,
  'EXPENSE_CATEGORY:': 5, // 5 nhãn phổ thông global (V7 bước 1)
  // K7b · V5 (D108b · 2026-08-17) — 2 kind mới nạp trong migration K7b:
  'TRAFFIC_TIER:':     8,  // <10K · 10K-50K · 50K-100K · 100K-500K · 500K-1M · 1M-5M · 5M-10M · 10M+
  'MIN_PAY_TIER:':     9,  // $0 · $10 · $25 · $50 · $100 · $200 · $500 · $1000 · Other
});
const counts = {};
for (const r of seeded) {
  const k = `${r.kind}:${r.parentValue ?? ''}`;
  counts[k] = (counts[k] || 0) + 1;
}
for (const [k, want] of Object.entries(EXPECTED)) {
  const got = counts[k] || 0;
  if (got !== want) {
    badLog(`(a) count ${k} = ${got}, kỳ vọng ${want} (đo từ xlsx CK Team NEWEST 1508.xlsx)`);
  }
}
if (fail === 0) okLog(`(a) ${Object.keys(EXPECTED).length} bộ (kind, parentValue) khớp xlsx+D108b (post-D434 · CRITERIA+PPC_STATUS retired)`);

// ── (b) 0 mồ côi: mọi parentValue trỏ tới value tồn tại trong kind cha ─────
const valuesByKind = {};
for (const r of seeded) {
  (valuesByKind[r.kind] = valuesByKind[r.kind] || new Set()).add(r.value);
}
let orphanCount = 0;
for (const r of seeded) {
  if (r.parentValue == null) continue;
  const parentKind = PARENT_KIND[r.kind];
  if (!parentKind) {
    badLog(`(b) row ${r.kind}='${r.value}' có parentValue mà PARENT_KIND không khai — sổ dữ liệu lệch migration`);
    orphanCount++;
    continue;
  }
  if (!valuesByKind[parentKind]?.has(r.parentValue)) {
    badLog(`(b) MỒ CÔI: ${r.kind}='${r.value}' parentValue='${r.parentValue}' — không có trong ${parentKind}`);
    orphanCount++;
  }
}
if (orphanCount === 0) okLog('(b) 0 dòng mồ côi (mọi parentValue có cha tồn tại trong kind cha)');

// ── (c) Không nạp 6 nhóm bị loại · không nạp lại ACCOUNT_TYPE ──────────────
const FORBIDDEN_KINDS_IN_MIGRATION = [
  // 8 cột sheet bị loại (D40·D51·D56·D58) — không được thành taxonomy kind:
  'TRAFFIC', 'MIN_PAY', 'EMAIL', 'PASSWORD', 'KYC_PERSON',
  'WALLET_ADDRESS', 'CURRENCY_KIND', 'TEAM_MEMBER',
  'ACCOUNT_TYPE', // đã seed ở K3a — CẤM seed lại (feedback_data_gate_needs_a_writer + E4)
];
for (const k of FORBIDDEN_KINDS_IN_MIGRATION) {
  if (valuesByKind[k]) {
    badLog(`(c) kind '${k}' xuất hiện trong migration K7a-v2 — vi phạm ranh giới D98/D58/D56 hoặc trùng K3a`);
  }
}
okLog('(c) 6 nhóm loại · ACCOUNT_TYPE không seed lại');

// ── (d) 0 hằng danh sách GIÁ TRỊ trong src/ ────────────────────────────────
// Lấy tập value đã seed, khẳng định không file src/ nào chứa ≥3 giá trị đó
// trong CÙNG một mảng (`[...]`). Bỏ qua thư mục taxonomy — chứa PARENT_KIND
// và REFERENCED_BY (từ vựng cấu trúc, không phải danh sách lựa chọn).
const SRC_DIR = resolve(CWD, 'src');
const EXEMPT_PATTERNS = [
  'src/lib/taxonomy/',          // sổ dữ liệu chuẩn (PARENT_KIND/REFERENCED_BY)
  'src/lib/pandora/',           // file sinh (atlas.generated.json — không tính)
  'src/app/api/admin/taxonomy/',// route chỉ có tên KIND, không có danh sách value
  // Va trùng ngữ nghĩa (khác lĩnh vực) — đã kiểm tay 16/08:
  'src/app/(dash)/reports/ReportsClient.tsx',
  // ↑ Daily/Weekly/Monthly là NHÃN TẦN SUẤT LỊCH BÁO CÁO (cronHint 'DAILY_SUMMARY' …),
  //   không phải PAY_TERM affiliate — trùng chuỗi tiếng Anh, khác lĩnh vực.
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) {
      // skip build artifacts
      if (name === 'node_modules' || name === '.next') continue;
      walk(abs, out);
    } else if (/\.(ts|tsx|mts|mjs|js)$/.test(name)) {
      out.push(abs);
    }
  }
  return out;
}

function relPath(abs) {
  return abs.replace(CWD + '\\', '').replace(CWD + '/', '').replace(/\\/g, '/');
}

const srcFiles = walk(SRC_DIR);
const SEEDED_VALUES = seeded.map((r) => r.value);
// Loại token quá thông dụng (VD 'Other', 'Trend', 'Traffic') để tránh false positive khi grep
// riêng lẻ. Với luật ≥3 giá trị TRONG MỘT MẢNG thì bản thân đã tự lọc noise.
const arrayRe = /\[[\s\S]{0,500}?\]/g;
let hardcodeHits = 0;
for (const f of srcFiles) {
  const rel = relPath(f);
  if (EXEMPT_PATTERNS.some((p) => rel.includes(p))) continue;
  const src = readFileSync(f, 'utf8');
  for (const arrMatch of src.matchAll(arrayRe)) {
    const arr = arrMatch[0];
    const hits = new Set();
    for (const v of SEEDED_VALUES) {
      // Chuỗi literal có dấu " ' " hoặc backtick
      if (arr.includes(`'${v}'`) || arr.includes(`"${v}"`) || arr.includes(`\`${v}\``)) {
        hits.add(v);
      }
      if (hits.size >= 3) break;
    }
    if (hits.size >= 3) {
      badLog(`(d) file ${rel} có mảng chứa ${hits.size} giá trị đã seed [${[...hits].slice(0, 3).join(', ')}…] — chuyển thành đọc DB (E12a · luật 11)`);
      hardcodeHits++;
      break;
    }
  }
}
if (hardcodeHits === 0) okLog(`(d) 0 mảng cứng ≥3 giá trị đã seed trong ${srcFiles.length} file src/`);

// ── (e) Màn chung /settings/catalog ─────────────────────────────────────────
const CATALOG_DIR = resolve(CWD, 'src/app/(dash)/settings/catalog');
const catalogPage    = readFileSync(join(CATALOG_DIR, 'page.tsx'), 'utf8');
const catalogClient  = readFileSync(join(CATALOG_DIR, 'CatalogClient.tsx'), 'utf8');
const catalogTabs    = readFileSync(join(CATALOG_DIR, 'tabs.ts'), 'utf8');
const dbItems        = readFileSync(join(CATALOG_DIR, 'database-items.ts'), 'utf8');

// e1) FOUNDER+ gác server
if (!/hasWsRole\(session,\s*'FOUNDER'\)/.test(catalogPage)) badLog(`(e) /settings/catalog page.tsx phải gác FOUNDER+ ở server`);

// e2) tabs.ts khai đủ 4 tab K7a-v2 (id · label · scope · minRole); K7c-α
//     thêm tab thứ 5 'aos-sheet' — chấp nhận. Guard neo TỐI THIỂU 4 tab
//     bắt buộc + tối đa 5 tab (tab 5 aos-sheet đã ship K7c-α).
const tabIdMatches = [...catalogTabs.matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]);
const expectedTabs = ['database', 'currencies', 'job-titles', 'expense-categories'];
const allowedExtras = new Set(['aos-sheet']);
const missingRequired = expectedTabs.filter((t) => !tabIdMatches.includes(t));
const unexpectedExtras = tabIdMatches.filter((t) => !expectedTabs.includes(t) && !allowedExtras.has(t));
if (missingRequired.length > 0) {
  badLog(`(e) tabs.ts thiếu tab bắt buộc [${missingRequired.join(', ')}] — đo thấy [${tabIdMatches.join(', ')}]`);
}
if (unexpectedExtras.length > 0) {
  badLog(`(e) tabs.ts có tab ngoài whitelist [${unexpectedExtras.join(', ')}] — cần D-decision cho khối tương ứng`);
}
for (const key of ['label:', 'scope:', 'minRole:']) {
  if (!catalogTabs.includes(key)) badLog(`(e) tabs.ts thiếu trường '${key}' — tab phải khai dạng DỮ LIỆU (D102)`);
}

// e3) Nhãn phạm vi (D102): CatalogClient render scopeLabel
if (!/scopeLabel\(/.test(catalogClient)) badLog(`(e) CatalogClient.tsx phải render scopeLabel(...) — nhãn phạm vi bắt buộc (D102)`);
if (!/Phạm vi:/.test(catalogClient)) badLog(`(e) CatalogClient.tsx phải hiển thị label "Phạm vi:" trên mỗi tab`);

// e4) SINGLE_LEVEL_KINDS phải có ĐÚNG 10 mục (post-D434: PPC_STATUS retired · was 11).
//     Đột biến CHỨNG MINH VẪN ĐỎ: xoá 1 kind khỏi SINGLE_LEVEL_KINDS ⇒ length=9 ⇒ (e4) ĐỎ.
if (SINGLE_LEVEL_KINDS.length !== 10) {
  badLog(`(e4) SINGLE_LEVEL_KINDS phải có ĐÚNG 10 mục (post-D434), đọc từ database-items.mjs thấy ${SINGLE_LEVEL_KINDS.length}`);
} else {
  okLog(`(e4) SINGLE_LEVEL_KINDS = 10 mục (post-D434 · PPC_STATUS retired · K7a-v2 8 + K7b/D108b 2 tier)`);
}

// e5) 🟥 ASSERTION THẬT trên buildDatabaseItems HÀNG THẬT (F3):
//     buildDatabaseItems(<nhánh từ migration>).length === 10 + 1 + 1 × n.
//     Post-D434 formula: 10 SINGLE (PPC_STATUS dropped) + 1 ACCOUNT_TYPE + 1×n
//     per branch (CRITERIA dropped · only NICHE_MINOR remains as BRANCHED_KIND).
//     Đột biến F6.1 (`for (const b of [])`) ⇒ items thiếu n dòng ⇒ ĐỎ.
const nicheMajors = seeded.filter((r) => r.kind === 'NICHE_MAJOR').map((r) => r.value);
{
  const items = buildDatabaseItems(nicheMajors);
  const expected = 10 + 1 + 1 * nicheMajors.length;
  if (items.length !== expected) {
    badLog(`(e5) buildDatabaseItems(${nicheMajors.length} nhánh).length = ${items.length}, kỳ vọng 10+1+1×${nicheMajors.length} = ${expected}`);
  } else {
    okLog(`(e5) buildDatabaseItems(${nicheMajors.length} nhánh) = ${items.length} mục (công thức 10+1+1×n · D434 CRITERIA+PPC_STATUS retired)`);
  }
  // ÂM: id phải duy nhất
  const ids = items.map((it) => it.id);
  if (new Set(ids).size !== ids.length) {
    badLog(`(e5) id trùng lặp trong buildDatabaseItems: [${ids.filter((v, i, a) => a.indexOf(v) !== i).join(', ')}]`);
  }
  // ÂM: mọi mục nhánh mang đúng parentValue
  // Post-D434: only NICHE_MINOR remains as BRANCHED_KIND (CRITERIA dropped) so
  // branched count is 1×n, not 2×n.
  const branchedItems = items.filter((it) => it.parentValue != null);
  const wantBranchedCount = 1 * nicheMajors.length;
  if (branchedItems.length !== wantBranchedCount) {
    badLog(`(e5) mục nhánh (parentValue != null) = ${branchedItems.length}, kỳ vọng 1×${nicheMajors.length} = ${wantBranchedCount} (post-D434)`);
  }
  for (const it of branchedItems) {
    if (!nicheMajors.includes(it.parentValue)) {
      badLog(`(e5) mục ${it.id} có parentValue='${it.parentValue}' không nằm trong NICHE_MAJOR seed`);
    }
  }
}

// F3 ÂM: page.tsx + DatabaseTab.tsx phải DÙNG buildDatabaseItems; không file nào trong catalog/
// tự dựng mảng mục riêng.
const dbTab = readFileSync(join(CATALOG_DIR, 'DatabaseTab.tsx'), 'utf8');
if (!/buildDatabaseItems\s*\(/.test(catalogPage)) badLog(`(e5) page.tsx PHẢI gọi buildDatabaseItems(...) — không có`);
if (!/DatabaseItem/.test(dbTab)) badLog(`(e5) DatabaseTab.tsx PHẢI dùng type DatabaseItem — không có`);
// dbItems (database-items.ts) chỉ được re-export + activeNicheMajorsQuery — không dựng mảng mục
if (/for\s*\(\s*const\s+\w+\s+of\s+SINGLE_LEVEL_KINDS/.test(dbItems)) {
  badLog(`(e5) database-items.ts (adapter) không được có logic build — sổ + buildDatabaseItems nằm ở .mjs`);
}

// e6) 14 + 10 = 24 cột sheet (post-D434 Q-AOD-12 a-FULL):
//     LOADED dẫn từ EXPECTED (đã khoá ở a) trừ EXPENSE_CATEGORY (không từ sheet)
//     + ACCOUNT_TYPE = 14. SKIPPED giảm bao trọn 4 cột retired (PPC_STATUS +
//     3 CRITERIA nhánh × Vật Lý/Số/Tài Chính) — Sheet còn giữ nguyên 24 cột
//     header (D131: header unchanged trong M2 · sheet cột retired ghi BLANK).
//     6 SKIPPED cũ (Email·Password·KYC·WalletAddr·LoạiTiền·TeamXài) + 4 D434
//     retired = 10 SKIPPED. Chuỗi khoá: migration → (a) → EXPECTED → e6.
const SHEET_COLUMNS = 24;
const SKIPPED_COLUMNS = 10;
const expectedKeysFromSheet = Object.keys(EXPECTED).filter((k) => !k.startsWith('EXPENSE_CATEGORY'));
const LOADED_FROM_SHEET_PLUS_ACCOUNT_TYPE = expectedKeysFromSheet.length + 1; // +ACCOUNT_TYPE (K3a)
if (LOADED_FROM_SHEET_PLUS_ACCOUNT_TYPE + SKIPPED_COLUMNS !== SHEET_COLUMNS) {
  badLog(`(e6) ${LOADED_FROM_SHEET_PLUS_ACCOUNT_TYPE} nạp + ${SKIPPED_COLUMNS} loại = ${LOADED_FROM_SHEET_PLUS_ACCOUNT_TYPE + SKIPPED_COLUMNS} ≠ ${SHEET_COLUMNS} cột sheet — bảng EXPECTED lệch (thêm/bớt kind cần điều chỉnh SKIPPED_COLUMNS có tài liệu)`);
} else {
  okLog(`(e6) ${LOADED_FROM_SHEET_PLUS_ACCOUNT_TYPE} nạp (dẫn từ EXPECTED) + ${SKIPPED_COLUMNS} loại = 24 cột sheet Database (D101a·D108b)`);
}

// e7) ÂM: 2 route cũ đã xoá (D79)
for (const p of [
  'src/app/(dash)/settings/account-types/page.tsx',
  'src/app/(dash)/settings/currencies/page.tsx',
]) {
  try {
    statSync(resolve(CWD, p));
    badLog(`(e) ${p} phải bị XOÁ (V5 · D79) — vẫn còn`);
  } catch { /* mong đợi: không tồn tại */ }
}

// e8) ÂM: không thêm ô chọn "Nhánh" — nhánh sinh từ dữ liệu (E12a)
for (const [fname, src] of [['catalog/DatabaseTab.tsx', readFileSync(join(CATALOG_DIR, 'DatabaseTab.tsx'), 'utf8')]]) {
  if (/label:\s*'Nhánh'|placeholder.*Nhánh/i.test(src)) {
    badLog(`(e) ${fname} không được có ô chọn 'Nhánh' — nhánh phải sinh từ NICHE_MAJOR active`);
  }
}

// e9) ÂM: không tab nào ngoài whitelist (K7c-α đã ship tab 'aos-sheet').
//     Chấp nhận 4 (K7a-v2) hoặc 5 (K7a-v2 + K7c-α tab aos-sheet).
if (tabIdMatches.length > 5) {
  badLog(`(e) tabs.ts đang khai ${tabIdMatches.length} tab — tab ngoài whitelist cần D-decision`);
}

okLog(`(e) tablist ${tabIdMatches.length} tab · nhãn phạm vi · dữ liệu-hoá · dọn 2 route cũ · không tab rỗng`);

// ── (f) 3 cửa POST/PATCH/DELETE cùng gọi hàm quyết định chung ──────────────
const ROUTE = readFileSync(resolve(CWD, 'src/app/api/admin/taxonomy/route.ts'), 'utf8');
if (!/import\s*\{[^}]*decideCreate[^}]*\}\s*from\s*'@\/lib\/taxonomy\/catalog-rules\.mjs'/.test(ROUTE)) {
  badLog(`(f) route.ts phải import { decideCreate, decideRenameValue, decideDelete } từ catalog-rules.mjs`);
}
for (const [fn, name] of [
  ['POST', 'decideCreate'],
  ['PATCH', 'decideRenameValue'],
  ['DELETE', 'decideDelete'],
]) {
  const scope = ROUTE.match(new RegExp(`export\\s+async\\s+function\\s+${fn}[\\s\\S]*?(?=export\\s+async\\s+function|$)`));
  if (!scope || !scope[0].includes(name)) {
    badLog(`(f) route ${fn} phải gọi ${name}() từ catalog-rules.mjs`);
  }
}
okLog('(f) 3 cửa POST/PATCH/DELETE đều gọi hàm quyết định chung');

// ── (g) SQL ↔ ứng dụng cùng luật ────────────────────────────────────────────
// Migration có COALESCE trong cả HAI unique index; index cũ đã DROP.
if (!/DROP INDEX (IF EXISTS )?"Taxonomy_kind_value_global_key"/.test(MIG)) {
  badLog(`(g) migration phải DROP "Taxonomy_kind_value_global_key" (index cũ K3a)`);
}
if (!/DROP INDEX (IF EXISTS )?"Taxonomy_workspaceId_kind_value_key"/.test(MIG)) {
  badLog(`(g) migration phải DROP "Taxonomy_workspaceId_kind_value_key" (index cũ K3a)`);
}
// Strip SQL comments (`-- …` đến hết dòng) trước khi đếm — comment ≠ SQL thi hành.
const MIG_NO_COMMENTS = MIG.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const coalesceMatches = MIG_NO_COMMENTS.match(/COALESCE\("parentValue",\s*''\)/g) || [];
if (coalesceMatches.length < 2) {
  badLog(`(g) migration phải có COALESCE("parentValue", '') trong CẢ 2 unique index — đo ${coalesceMatches.length}`);
} else {
  okLog(`(g) SQL ↔ ứng dụng cùng luật (2 index COALESCE + 2 DROP index cũ)`);
}

// ── (h) 0 biểu thức phân quyền nào đọc jobTitle (D95) ──────────────────────
let jobTitleGateHits = 0;
for (const f of srcFiles) {
  const src = readFileSync(f, 'utf8');
  // Bắt biểu thức GÁC: hasAtLeast / hasWsRole / requireRole / assertCan* / gate* / .role === liền kề jobTitle
  const gateAndJobTitle = /(hasAtLeast|hasWsRole|requireRole|assertCan\w*|gate\w*|role\s*===).{0,120}jobTitle/;
  if (gateAndJobTitle.test(src)) {
    badLog(`(h) ${relPath(f)} — biểu thức phân quyền đọc jobTitle (D95 CẤM suy quyền từ chức vụ)`);
    jobTitleGateHits++;
  }
}
if (jobTitleGateHits === 0) okLog(`(h) 0 biểu thức gác đọc jobTitle (D95)`);

// ── (i) Danh sách NICHE_MAJOR không viết cứng ──────────────────────────────
let brokenI = 0;
for (const f of srcFiles) {
  const rel = relPath(f);
  if (EXEMPT_PATTERNS.some((p) => rel.includes(p))) continue;
  const src = readFileSync(f, 'utf8');
  // Đếm số giá trị NICHE_MAJOR xuất hiện trong file (không cần cùng một mảng — chặt hơn)
  const hits = new Set();
  for (const m of nicheMajors) {
    if (src.includes(`'${m}'`) || src.includes(`"${m}"`) || src.includes(`\`${m}\``)) hits.add(m);
  }
  if (hits.size >= 2) {
    badLog(`(i) ${rel} chứa ≥2 giá trị NICHE_MAJOR [${[...hits].join(', ')}] — phải đọc từ DB (E12a · luật 11)`);
    brokenI++;
  }
}
if (brokenI === 0) okLog(`(i) 0 file src/ chứa ≥2 giá trị NICHE_MAJOR (nhánh sinh từ DB)`);

// ── (j) HOTFIX-1 · Rào HÀNH ĐỘNG (luật 11, lần thứ tư) ───────────────────────
// Cho mỗi trường mà `PATCH /api/admin/taxonomy` chấp nhận, guard yêu cầu:
//   - value/order/active → PHẢI có trigger UI trong `src/app/(dash)/settings/catalog/`
//   - parentValue         → 🟥 ĐẢO CHIỀU: phải KHÔNG có (H4). Ai thêm nút là ĐỎ.
// Danh sách trường lấy TỪ CHÍNH ROUTE (readFileSync + bắt `body?.<field>`), KHÔNG chép tay.
{
  const routeSrc = readFileSync(resolve(CWD, 'src/app/api/admin/taxonomy/route.ts'), 'utf8');
  // Cắt riêng thân hàm PATCH (dừng ở `export async function DELETE`).
  const patchScope = routeSrc.match(/export\s+async\s+function\s+PATCH[\s\S]*?(?=export\s+async\s+function\s+DELETE)/);
  if (!patchScope) {
    badLog(`(j) không tìm thấy hàm PATCH trong route.ts`);
  } else {
    const patchText = patchScope[0];
    const bodyFields = new Set([...patchText.matchAll(/body\?\.\s*([a-zA-Z_][a-zA-Z_0-9]*)/g)].map((m) => m[1]));
    // `id` là identity, luôn cần cho mọi PATCH — không tính vào ma trận trigger.
    bodyFields.delete('id');
    // Chuẩn: value/order/active phải có trigger; parentValue phải KHÔNG có.
    const REQUIRED = new Set(['value', 'order', 'active']);
    const FORBIDDEN = new Set(['parentValue']);

    // Đọc mọi file .tsx trong catalog/ + gom text các call PATCH đến /api/admin/taxonomy.
    const CATALOG_DIR_J = resolve(CWD, 'src/app/(dash)/settings/catalog');
    const catalogFiles = readdirSync(CATALOG_DIR_J).filter((n) => n.endsWith('.tsx') || n.endsWith('.ts'));
    // Bắt fetch tới /api/admin/taxonomy + method PATCH + body JSON.stringify({...}).
    const patchCallRe = /fetch\s*\(\s*['"]\/api\/admin\/taxonomy['"][\s\S]{0,200}?method:\s*['"]PATCH['"][\s\S]{0,400}?body:\s*JSON\.stringify\s*\(\s*\{([^}]+)\}\s*\)/g;
    const triggeredFields = new Set();
    const triggerBySource = {}; // field → [file:...]
    for (const f of catalogFiles) {
      const abs = join(CATALOG_DIR_J, f);
      const src = readFileSync(abs, 'utf8');
      for (const m of src.matchAll(patchCallRe)) {
        const body = m[1];
        for (const fieldMatch of body.matchAll(/([a-zA-Z_][a-zA-Z_0-9]*)\s*:/g)) {
          const fld = fieldMatch[1];
          triggeredFields.add(fld);
          (triggerBySource[fld] = triggerBySource[fld] || []).push(f);
        }
      }
    }
    triggeredFields.delete('id');

    // REQUIRED: mọi field trong bodyFields ∩ REQUIRED phải xuất hiện ở triggeredFields.
    for (const fld of bodyFields) {
      if (REQUIRED.has(fld)) {
        if (!triggeredFields.has(fld)) {
          badLog(`(j) route.ts PATCH nhận '${fld}' mà catalog/ KHÔNG có trigger UI — mở cửa cho hành động (H3·H1)`);
        } else {
          okLog(`(j) '${fld}' có trigger UI (${[...new Set(triggerBySource[fld])].join(', ')})`);
        }
      }
    }
    // FORBIDDEN: mọi field trong FORBIDDEN có xuất hiện trong triggeredFields ⇒ ĐỎ (đảo chiều H4).
    for (const fld of FORBIDDEN) {
      if (triggeredFields.has(fld)) {
        badLog(`(j) 🟥 ĐẢO CHIỀU: catalog/ có trigger UI cho '${fld}' (H4 · CẤM sửa parentValue — chuyển nhánh = xoá+tạo lại) — nguồn: ${[...new Set(triggerBySource[fld])].join(', ')}`);
      } else {
        okLog(`(j) '${fld}' KHÔNG có trigger UI (đúng · H4)`);
      }
    }
    // Bổ trợ: nếu route mở nhận trường mới ngoài whitelist — báo để MASTER cập nhật ma trận.
    for (const fld of bodyFields) {
      if (!REQUIRED.has(fld) && !FORBIDDEN.has(fld)) {
        badLog(`(j) route.ts nhận trường '${fld}' chưa có trong ma trận REQUIRED/FORBIDDEN — cập nhật guard`);
      }
    }
  }
}

// ── TEST HÀNH VI trên catalog-rules.mjs thật (luật 8d) ──────────────────────
console.log('\n▶ K7a-v2 · V9 · test hành vi (≥7 ca trên catalog-rules.mjs thật)');

// H1: parentKindOf hoạt động (post-D434 · CRITERIA retired · parentKindOf('CRITERIA')=null)
if (parentKindOf('NICHE_MINOR') === 'NICHE_MAJOR' && parentKindOf('CRITERIA') == null && parentKindOf('STAGE') === null) {
  okLog('H1: parentKindOf trả đúng cho NICHE_MINOR/STAGE · CRITERIA retired (D434)');
} else {
  badLog('H1: parentKindOf sai');
}

// H2: childKindsOf('NICHE_MAJOR') = [NICHE_MINOR] (post-D434 · CRITERIA dropped)
const children = childKindsOf('NICHE_MAJOR').sort();
if (children.length === 1 && children[0] === 'NICHE_MINOR') {
  okLog('H2: childKindsOf(NICHE_MAJOR) = [NICHE_MINOR] (CRITERIA retired D434)');
} else {
  badLog(`H2: childKindsOf sai — got ${JSON.stringify(children)}`);
}

// H3: Tạo con KHÔNG CHA ⇒ từ chối
const d3 = decideCreate({ kind: 'NICHE_MINOR', parentValue: null, parentExists: false, parentActive: false });
if (!d3.ok && /parentValue required/.test(d3.reason)) {
  okLog('H3: tạo con NICHE_MINOR không cha ⇒ từ chối');
} else {
  badLog(`H3: NICHE_MINOR không cha phải từ chối — got ${JSON.stringify(d3)}`);
}

// H4: Tạo với cha không tồn tại ⇒ từ chối
const d4 = decideCreate({ kind: 'NICHE_MINOR', parentValue: 'X', parentExists: false, parentActive: false });
if (!d4.ok && /not found/.test(d4.reason)) {
  okLog('H4: cha không tồn tại ⇒ từ chối');
} else {
  badLog(`H4: sai — got ${JSON.stringify(d4)}`);
}

// H5: Tạo với cha active=false ⇒ từ chối (post-D434 · uses NICHE_MINOR · CRITERIA retired)
const d5 = decideCreate({ kind: 'NICHE_MINOR', parentValue: 'X', parentExists: true, parentActive: false });
if (!d5.ok && /inactive/.test(d5.reason)) {
  okLog('H5: cha inactive ⇒ từ chối (D434 · CRITERIA→NICHE_MINOR)');
} else {
  badLog(`H5: sai — got ${JSON.stringify(d5)}`);
}

// H6: Tạo với kind không có bậc cha mà truyền parentValue ⇒ từ chối
const d6 = decideCreate({ kind: 'STAGE', parentValue: 'Something', parentExists: true, parentActive: true });
if (!d6.ok && /not allowed/.test(d6.reason)) {
  okLog('H6: STAGE truyền parentValue ⇒ từ chối');
} else {
  badLog(`H6: sai — got ${JSON.stringify(d6)}`);
}

// H7: Đổi tên value có tham chiếu byValue > 0 ⇒ từ chối
const d7 = decideRenameValue({ kind: 'ACCOUNT_TYPE', isParent: false, refCount: 3, childCount: 0, changed: true });
if (!d7.ok && /in use/.test(d7.reason) && d7.referencedBy === 3) {
  okLog('H7: đổi tên value đang có 3 tham chiếu byValue ⇒ từ chối, referencedBy=3');
} else {
  badLog(`H7: sai — got ${JSON.stringify(d7)}`);
}

// H8: Đổi tên CHA có con ⇒ cho phép cascade (K5a · D125a đổi tên cờ: cascade → cascadeChild)
const d8 = decideRenameValue({ kind: 'NICHE_MAJOR', isParent: true, refCount: 0, childCount: 4, changed: true });
if (d8.ok && d8.cascadeChild && d8.childCount === 4) {
  okLog('H8: đổi tên NICHE_MAJOR có 4 con ⇒ cascadeChild');
} else {
  badLog(`H8: sai — got ${JSON.stringify(d8)}`);
}

// H9: Xoá dòng có refCount > 0 ⇒ soft-delete
const d9 = decideDelete({ refCount: 2, childCount: 0 });
if (d9.ok && d9.softDelete === true && d9.referencedBy === 2) {
  okLog('H9: xoá dòng có refCount=2 ⇒ soft-delete');
} else {
  badLog(`H9: sai — got ${JSON.stringify(d9)}`);
}

// H10: Xoá dòng sạch ⇒ hard-delete
const d10 = decideDelete({ refCount: 0, childCount: 0 });
if (d10.ok && d10.softDelete === false) {
  okLog('H10: xoá dòng sạch ⇒ hard-delete');
} else {
  badLog(`H10: sai — got ${JSON.stringify(d10)}`);
}

// ── F2 · TEST HÀNH VI trên database-items.mjs thật (luật 8d) ────────────────
console.log('\n▶ K7a-v2 · FIX-1 · F2 · test hành vi buildDatabaseItems (≥4 ca)');

// K-AFFPROFILE-MODEL M2 · 2026-09-13 · D434 Q-AOD-12 a-FULL:
// SINGLE_LEVEL_KINDS 11→10 (PPC_STATUS dropped) · BRANCHED_KINDS 2→1 (CRITERIA
// dropped) · buildDatabaseItems formula: 10 SINGLE + 1 ACCOUNT_TYPE + 1×n
// per NICHE_MAJOR branch (NICHE_MINOR only). D1 3 branches ⇒ 10+1+3 = 14.
// D1: 3 nhánh ⇒ 14 mục (D434: 10+1+1×3)
{
  const items = buildDatabaseItems(['B1', 'B2', 'B3']);
  if (items.length === 14) okLog('D1: buildDatabaseItems(3 nhánh) = 14 mục (D434 · 10+1+1×3)');
  else badLog(`D1: 3 nhánh phải cho 14 mục, got ${items.length}`);
}

// D2: 4 nhánh ⇒ 15 mục (D434: 10+1+1×4)
{
  const items = buildDatabaseItems(['B1', 'B2', 'B3', 'B4']);
  if (items.length === 15) okLog('D2: buildDatabaseItems(4 nhánh) = 15 mục (D434 · 10+1+1×4)');
  else badLog(`D2: 4 nhánh phải cho 15 mục, got ${items.length}`);
}

// D3: 0 nhánh ⇒ 11 mục (D434: 10 single + ACCOUNT_TYPE)
{
  const items = buildDatabaseItems([]);
  if (items.length === 11) okLog('D3: buildDatabaseItems(0 nhánh) = 11 mục (D434 · 10 single + ACCOUNT_TYPE)');
  else badLog(`D3: 0 nhánh phải cho 11 mục, got ${items.length}`);
}

// D4: id duy nhất + mọi mục nhánh mang parentValue khớp input
{
  const items = buildDatabaseItems(['Alpha', 'Beta']);
  const ids = items.map((it) => it.id);
  const uniq = new Set(ids);
  if (uniq.size !== ids.length) {
    badLog(`D4: id trùng lặp: ${ids.filter((v, i, a) => a.indexOf(v) !== i)}`);
  } else {
    okLog(`D4: ${ids.length} id duy nhất`);
  }
  // Mỗi kind trong BRANCHED_KINDS phải sinh 1 mục per nhánh, parentValue khớp
  for (const b of BRANCHED_KINDS) {
    for (const branch of ['Alpha', 'Beta']) {
      const it = items.find((i) => i.id === `${b.kind}::${branch}`);
      if (!it) { badLog(`D4: thiếu mục ${b.kind}::${branch}`); continue; }
      if (it.kind !== b.kind || it.parentValue !== branch) {
        badLog(`D4: mục ${it.id} sai kind/parentValue: ${JSON.stringify(it)}`);
      }
    }
  }
  okLog(`D4: mọi mục nhánh mang đúng kind + parentValue`);
  // ACCOUNT_TYPE luôn có mặt (mục cuối cùng theo design)
  if (!items.find((it) => it.id === ACCOUNT_TYPE_ITEM.kind)) {
    badLog(`D4: thiếu ACCOUNT_TYPE trong output`);
  }
}

// ── HOTFIX-1 · H2 · TEST HÀNH VI trên order-math.mjs thật (luật 8d) ─────────
console.log('\n▶ K7a-v2 · HOTFIX-1 · H2 · test hành vi computeOrderForPosition');

// Mẫu 5 dòng, order thưa bước 10.
const sample = () => [
  { id: 1, order: 10 },
  { id: 2, order: 20 },
  { id: 3, order: 30 },
  { id: 4, order: 40 },
  { id: 5, order: 50 },
];

// O1: về đầu — id=5 → pos=1
{
  const c = computeOrderForPosition(sample(), 5, 1);
  if (c.mode === 'single' && c.id === 5 && c.order === 0) {
    okLog('O1: id=5 về đầu ⇒ single, order=0 (chèn trước 10)');
  } else {
    badLog(`O1: sai — ${JSON.stringify(c)}`);
  }
}

// O2: về cuối — id=1 → pos=5
{
  const c = computeOrderForPosition(sample(), 1, 5);
  if (c.mode === 'single' && c.id === 1 && c.order === 60) {
    okLog('O2: id=1 về cuối ⇒ single, order=60 (sau 50)');
  } else {
    badLog(`O2: sai — ${JSON.stringify(c)}`);
  }
}

// O3: chèn giữa — id=1 → pos=3 (giữa 30 và 40)
{
  const c = computeOrderForPosition(sample(), 1, 3);
  // targetList sau khi bỏ id=1 = [2,3,4,5]. Chèn id=1 vào vị trí 3 (0-index 2) ⇒
  // [2,3,1,4,5]. Hàng xóm: before=id=3 (order=30), after=id=4 (order=40). mid = 35.
  if (c.mode === 'single' && c.id === 1 && c.order === 35) {
    okLog('O3: id=1 → pos=3 ⇒ single, order=35 (điểm giữa 30-40)');
  } else {
    badLog(`O3: sai — ${JSON.stringify(c)}`);
  }
}

// O4: HẾT KHOẢNG ⇒ RENUMBER. Tạo mẫu order sát nhau (chênh 1) ⇒ midpoint = before ⇒ renumber.
{
  const tight = [
    { id: 1, order: 10 },
    { id: 2, order: 11 }, // chênh 1 với id=1
    { id: 3, order: 12 },
    { id: 4, order: 13 },
  ];
  const c = computeOrderForPosition(tight, 4, 2);
  if (c.mode === 'renumber' && c.updates.length === 4) {
    // Sau move id=4 vào pos=2: [1, 4, 2, 3] ⇒ orders 10, 20, 30, 40
    const expected = [
      { id: 1, order: 10 },
      { id: 4, order: 20 },
      { id: 2, order: 30 },
      { id: 3, order: 40 },
    ];
    const same = JSON.stringify(c.updates) === JSON.stringify(expected);
    if (same) okLog('O4: hết khoảng ⇒ renumber toàn nhóm theo bước 10');
    else badLog(`O4: renumber ra sai thứ tự — got ${JSON.stringify(c.updates)}, want ${JSON.stringify(expected)}`);
  } else {
    badLog(`O4: sai mode — ${JSON.stringify(c)}`);
  }
}

// O5: targetPosition ngoài 1..n ⇒ kẹp biên
{
  const c1 = computeOrderForPosition(sample(), 3, -5);
  const c2 = computeOrderForPosition(sample(), 3, 999);
  const okLo = c1.mode === 'single' && c1.order === 0;   // pos kẹp = 1
  const okHi = c2.mode === 'single' && c2.order === 60;  // pos kẹp = 5
  if (okLo && okHi) {
    okLog('O5: targetPosition ngoài biên ⇒ kẹp về [1..n] đúng cách');
  } else {
    badLog(`O5: sai — lo=${JSON.stringify(c1)} hi=${JSON.stringify(c2)}`);
  }
}

// O6: danh sách 1 phần tử
{
  const c = computeOrderForPosition([{ id: 42, order: 100 }], 42, 1);
  if (c.mode === 'single' && c.id === 42 && c.order === 100) {
    okLog('O6: n=1 ⇒ idempotent, giữ order');
  } else {
    badLog(`O6: sai — ${JSON.stringify(c)}`);
  }
}

// O7: idempotent — di đúng chỗ mình đang đứng
{
  const c = computeOrderForPosition(sample(), 3, 3);
  if (c.mode === 'single' && c.id === 3 && c.order === 30) {
    okLog('O7: di đúng vị trí đang đứng ⇒ idempotent');
  } else {
    badLog(`O7: sai — ${JSON.stringify(c)}`);
  }
}

// ── Bất biến sổ dữ liệu: mọi kind trong REFERENCED_BY phải có `byValue: boolean` ──
for (const [k, arr] of Object.entries(REFERENCED_BY)) {
  for (const r of arr) {
    if (typeof r.byValue !== 'boolean' || typeof r.model !== 'string' || typeof r.column !== 'string') {
      badLog(`REFERENCED_BY[${k}] thiếu field: ${JSON.stringify(r)}`);
    }
  }
}
okLog(`REFERENCED_BY: ${Object.keys(REFERENCED_BY).length} kind với đủ field (model/column/byValue)`);

console.log(`\n▶ TỔNG: ${pass} pass · ${fail} fail`);
