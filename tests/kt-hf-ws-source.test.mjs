// HF-WS-SOURCE · guard chống bệnh two-source lần thứ HAI
// (D109 · D110 · luật 11 — vi phạm lần 2 ⇒ thành CƠ CHẾ).
//
// Ca gốc 17/08: Jason đăng nhập Founder thường, cookie kẹt `system-root`.
// `resolveActiveWorkspace` LỌC → nút chọn ghi "CK Team".
// `getEffectiveRole` / `scopeWorkspaceId` / 3 hàm `access.ts` ĐỌC cookie THÔ
// (không lọc) → nạp 16 offer của system-root, bấm vào 404. Nặng hơn 404:
// `getEffectiveRole` trả `wsRole` theo workspace SAI ⇒ leo thang quyền
// qua cookie cũ (LEADER nhóm A / STAFF nhóm B).
//
// Fix HF-WS-SOURCE (V1·V2): rút hàm chung `resolveEffectiveWorkspaceId`
// (`effective-workspace-lookup.ts`), mọi cửa non-SYSTEM đi qua đây. Hàm
// thuần `pickEffectiveWorkspace` (`effective-workspace.mjs`) giữ quyết định.
//
// Guard 3 lớp:
//   §a · ÂM · CHỐNG TÁI PHÁT — whitelist đóng đúng 2 file, ngoài ⇒ ĐỎ.
//   §b · DƯƠNG · 5 cửa đích đều gọi hàm chung (đọc source thật).
//   §c · TEST HÀNH VI (luật 8d) — hàm thuần trên 4 ca chuẩn.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickEffectiveWorkspace } from '../src/lib/effective-workspace.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

function relFromSrc(p) {
  return relative(SRC, p).split(/[\\/]/).join('/');
}

function readSrc(rel) {
  return readFileSync(join(SRC, rel), 'utf8');
}

// Strip line + block comments (KHÔNG hoàn hảo cho string literals nhưng đủ
// để bỏ mọi comment về tên hàm mà không dính string thật — regex cẩn thận).
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

// ═══ §a · ÂM · CHỐNG TÁI PHÁT ══════════════════════════════════════════
// Quét src/lib · src/app/api · src/app/(dash). Whitelist ĐÓNG đúng 2 file:
//   - workspace.ts (nguồn định nghĩa + ruột resolveActiveWorkspace đã lọc)
//   - effective-workspace-lookup.ts (chính hàm chung — có local wrapper)
// Ngoài whitelist chứa `readWorkspaceCookie(` hoặc `readActiveWorkspaceId(`
// trong non-comment ⇒ ĐỎ. Thêm cửa mới đọc thô ⇒ ĐỎ.
console.log('\n▶ §a. CHỐNG TÁI PHÁT — quét src/lib + src/app/api + src/app/(dash)');

// Whitelist ĐÓNG. Master D111 chốt 2 khái niệm:
//   1. `workspace.ts`  — nguồn định nghĩa + `resolveActiveWorkspace` đọc rồi
//      lọc ngay (là nguồn chuẩn cho họ có-lọc).
//   2. `effective-workspace-lookup.ts` — chính hàm chung mới. Hôm nay nó gọi
//      cookies() qua wrapper local `readCookieWsId` (tên KHÁC) nên regex
//      không hit, whitelist trước để tương lai hàm chung mở rộng KHÔNG bị
//      guard tự đá. Nếu về sau ai đó thêm gọi trực tiếp `readWorkspaceCookie`
//      từ đây thì đó vẫn là hàm chung, được phép.
// KHÔNG có mục thứ ba (Master strict D111 chốt).
const WHITELIST = new Set([
  'lib/workspace.ts',
  'lib/effective-workspace-lookup.ts',
]);
// Chỉ file MẶC ĐỊNH thực sự đọc thô (workspace.ts) là bắt buộc có hit;
// hàm chung whitelist trước cho tương lai (xem chú thích trên).
const WHITELIST_MUST_HIT = new Set(['lib/workspace.ts']);

const RAW_READ_PATTERN = /\breadWorkspaceCookie\s*\(|\breadActiveWorkspaceId\s*\(/;

const roots = [
  join(SRC, 'lib'),
  join(SRC, 'app', 'api'),
  join(SRC, 'app', '(dash)'),
];

const scanned = [];
const violations = [];
for (const root of roots) {
  for (const file of walk(root)) {
    const rel = relFromSrc(file);
    scanned.push(rel);
    if (WHITELIST.has(rel)) continue;
    const raw = readFileSync(file, 'utf8');
    const stripped = stripComments(raw);
    if (RAW_READ_PATTERN.test(stripped)) {
      violations.push(rel);
    }
  }
}
assert(scanned.length >= 100, `§a quét được ${scanned.length} file (≥100 hợp lý)`);
assert(
  violations.length === 0,
  violations.length === 0
    ? `§a 0 file ngoài whitelist đọc thô readWorkspaceCookie/readActiveWorkspaceId (whitelist=[${[...WHITELIST].join(', ')}])`
    : `§a ${violations.length} file ngoài whitelist đọc thô: ${violations.join(' · ')}`,
);
// Coverage: file whitelist BẮT BUỘC có hit phải tồn tại và có hit thật —
// chống người dọn code sau này bỏ quên. effective-workspace-lookup.ts
// whitelist trước cho tương lai (xem chú thích ở khai báo WHITELIST_MUST_HIT).
for (const w of WHITELIST_MUST_HIT) {
  const src = readSrc(w);
  const stripped = stripComments(src);
  assert(
    RAW_READ_PATTERN.test(stripped),
    `§a whitelist bắt buộc ${w} có readWorkspaceCookie(/readActiveWorkspaceId( — không thừa`,
  );
}

// ═══ §b · DƯƠNG · 5 CỬA gọi hàm chung ════════════════════════════════════
// Đọc source thật, xác nhận resolveEffectiveWorkspaceId được gọi ở 5 nhóm:
//   1. auth.ts::getEffectiveRole
//   2. access.ts (3 hàm: workspaceScopeFilter · visibleEmployeesFilter · visibleDepartmentsFilter)
//   3. ws-scope.ts (3 hàm: withWorkspaceScope · writeWorkspaceId · scopeWorkspaceId)
//   4. employee-context.ts::getActiveEmployeeId
//   5. api routes (analytics-hub/export · users · users/[id] · lpp/2fa-code)
// 3 page dash: analytics-hub/expense · employees/activity · users
console.log('\n▶ §b. 5 CỬA đều gọi resolveEffectiveWorkspaceId (source-truth)');

const CALLERS = [
  ['lib/auth.ts',                                     'getEffectiveRole',           1],
  ['lib/access.ts',                                   'workspaceScopeFilter',       1],
  ['lib/access.ts',                                   'visibleEmployeesFilter',     1],
  ['lib/access.ts',                                   'visibleDepartmentsFilter',   1],
  ['lib/ws-scope.ts',                                 'withWorkspaceScope',         1],
  ['lib/ws-scope.ts',                                 'writeWorkspaceId',           1],
  ['lib/ws-scope.ts',                                 'scopeWorkspaceId',           1],
  ['lib/employee-context.ts',                         'getActiveEmployeeId',        1],
  ['app/api/analytics-hub/export/route.ts',           'fetchRowsForTab',            1],
  ['app/api/users/route.ts',                          'GET',                        1],
  ['app/api/users/[id]/route.ts',                     'PUT',                        1],
  ['app/(dash)/analytics-hub/expense/page.tsx',       'default',                    1],
  ['app/(dash)/employees/activity/page.tsx',          'default',                    1],
  ['app/(dash)/users/page.tsx',                       'default',                    1],
];

// §b1 · các caller đều có ít nhất N lần gọi resolveEffectiveWorkspaceId
for (const [rel, label, minCalls] of CALLERS) {
  const src = readSrc(rel);
  const stripped = stripComments(src);
  const calls = (stripped.match(/\bresolveEffectiveWorkspaceId\s*\(/g) || []).length;
  assert(
    calls >= minCalls,
    `§b1 ${rel} (${label}) gọi resolveEffectiveWorkspaceId ≥${minCalls} lần (thực: ${calls})`,
  );
}

// §b2 · 2fa-code (D111b · FIX-1) — bất biến MỚI: nhánh lpp.authenticated
// 0 delta. Import tĩnh cho hàm chung + XOÁ import chết readWorkspaceCookie.
{
  const src = readSrc('app/api/lpp/2fa-code/route.ts');
  const stripped = stripComments(src);
  assert(
    /import\s*\{[^}]*\bresolveEffectiveWorkspaceId\b[^}]*\}\s*from\s*['"]@\/lib\/effective-workspace-lookup['"]/.test(stripped),
    '§b2 2fa-code static import { resolveEffectiveWorkspaceId } từ @/lib/effective-workspace-lookup',
  );
  assert(
    /\bresolveEffectiveWorkspaceId\s*\(\s*session\s*\)/.test(stripped),
    '§b2 2fa-code gọi resolveEffectiveWorkspaceId(session) trong nhánh else if (session)',
  );
  // Nhánh lpp.authenticated bất biến — vẫn kiểm workspace bằng lpp.workspaceId
  assert(
    /if\s*\(\s*row\.workspaceId\s*!==\s*lpp\.workspaceId\s*\)/.test(stripped),
    '§b2 2fa-code nhánh lpp.authenticated bất biến (row.workspaceId !== lpp.workspaceId)',
  );
  // ÂM: dead code cleanup — FIX-1 xoá import chết readWorkspaceCookie.
  assert(
    !/\breadWorkspaceCookie\b/.test(stripped),
    '§b2 2fa-code KHÔNG còn tham chiếu readWorkspaceCookie (dead code đã xoá — FIX-1)',
  );
  // ÂM: không dùng dynamic import cho hàm chung (workaround FIX-1 loại bỏ).
  assert(
    !/import\s*\(\s*['"]@\/lib\/effective-workspace-lookup['"]\s*\)/.test(stripped),
    '§b2 2fa-code KHÔNG còn dynamic import — dùng static (FIX-1)',
  );
}

// §b3 · D464 (Block 2a): writeWorkspaceId THROWS khi KHÔNG có active workspace —
// KHÔNG còn fallback `?? getSystemRootWorkspaceId()` (dump target system-root đã
// gỡ · Task F · write phải fail LOUD, không im lặng ghi sai chỗ).
{
  const src = readSrc('lib/ws-scope.ts');
  const stripped = stripComments(src);
  assert(
    /writeWorkspaceId[\s\S]*?if\s*\(\s*wsId\s*==\s*null\s*\)[\s\S]*?throw\s+new\s+Error/.test(stripped),
    '§b3 ws-scope.ts writeWorkspaceId THROWS khi wsId null (D464 · no SYSTEM_ROOT fallback)',
  );
  assert(
    !/getSystemRootWorkspaceId/.test(stripped),
    '§b3 ws-scope.ts KHÔNG còn getSystemRootWorkspaceId (D464 · Task F)',
  );
}

// §b5 · Tổng gọi per file (chặt hơn §b1) — chống bỏ 1 hàm mà tổng vẫn ≥1.
// access.ts có 3 hàm cần gọi · ws-scope.ts có 3 hàm cần gọi ⇒ mỗi file
// PHẢI đúng 3 lần (không thừa không thiếu).
console.log('\n▶ §b5. TỔNG GỌI per file (== chống bỏ hàm)');
// K-AFFPROFILE-MODEL M1 (2026-09-13 · Master 2 · D411 · R-M1):
// access.ts now has 4 filter helpers — visibleProfilesFilter added alongside
// workspaceScopeFilter · visibleEmployeesFilter · visibleDepartmentsFilter.
// Every filter calls resolveEffectiveWorkspaceId in its non-SYSTEM branch.
const FILE_TOTALS = [
  ['lib/access.ts',   4, ['workspaceScopeFilter', 'visibleEmployeesFilter', 'visibleDepartmentsFilter', 'visibleProfilesFilter']],
  ['lib/ws-scope.ts', 3, ['withWorkspaceScope', 'writeWorkspaceId', 'scopeWorkspaceId']],
];
for (const [rel, expected, fnNames] of FILE_TOTALS) {
  const src = readSrc(rel);
  const stripped = stripComments(src);
  const calls = (stripped.match(/\bresolveEffectiveWorkspaceId\s*\(/g) || []).length;
  assert(
    calls === expected,
    `§b5 ${rel} có ${calls} lần gọi resolveEffectiveWorkspaceId (kỳ vọng ${expected}, cho: ${fnNames.join(', ')})`,
  );
}

// §b4 · getEffectiveRole trở thành wrapper thuần cho hàm chung (RULE-3).
{
  const src = readSrc('lib/auth.ts');
  const stripped = stripComments(src);
  // Regex nới rộng vì signature có Promise<{ ... }> chứa `{` nested.
  // Cho phép tối đa 400 char giữa signature và return; thân hàm phải kết
  // thúc ngay sau `resolveEffectiveWorkspaceId(session)` (không có thêm logic).
  // PERF-01α: chấp nhận cả `export async function` (form gốc) lẫn
  // `export const getEffectiveRole = cache(async …)` (form wrap React cache()).
  assert(
    /export\s+(?:async\s+function\s+getEffectiveRole\b|const\s+getEffectiveRole\s*=\s*cache\s*\(\s*async\b)[\s\S]{0,400}?return\s+resolveEffectiveWorkspaceId\s*\(\s*session\s*\)\s*;?\s*[\}\)]/.test(stripped),
    '§b4 auth.ts getEffectiveRole là wrapper trực tiếp resolveEffectiveWorkspaceId(session)',
  );
  // ÂM: không còn readActiveWorkspaceId (bản chép nội bộ đã bị xoá)
  assert(
    !/readActiveWorkspaceId/.test(stripped),
    '§b4 auth.ts KHÔNG còn readActiveWorkspaceId (xoá bản chép nội bộ)',
  );
}

// ═══ §c · TEST HÀNH VI (luật 8d — hàm thuần trên hàng thật) ═════════════
console.log('\n▶ §c. TEST HÀNH VI — pickEffectiveWorkspace trên 4 ca chuẩn');

const HIDDEN = 'system-root';
const membershipSysCk = [
  { workspace: { id: 1, slug: 'system-root' }, role: 'FOUNDER', isDefault: false },
  { workspace: { id: 3, slug: 'ck-team' },     role: 'FOUNDER', isDefault: false },
];
const membershipCkOnly = [
  { workspace: { id: 3, slug: 'ck-team' },     role: 'LEADER',  isDefault: true },
];
const membershipSysFirst = [
  { workspace: { id: 1, slug: 'system-root' }, role: 'FOUNDER', isDefault: false },
  { workspace: { id: 3, slug: 'ck-team' },     role: 'STAFF',   isDefault: false },
];

// §c1 · cookie=system-root · isElevated=false ⇒ KHÔNG trả system-root,
// rơi xuống fallback ĐÃ LỌC → ck-team (ca gốc bug two-source Jason gặp).
{
  const r = pickEffectiveWorkspace({
    isElevated: false, cookieWsId: 1, memberships: membershipSysCk, hiddenSlug: HIDDEN,
  });
  assert(
    r.wsId === 3 && r.wsRole === 'FOUNDER',
    `§c1 cookie=1 (system-root) + non-SYSTEM ⇒ wsId=${r.wsId} wsRole=${r.wsRole} (kỳ vọng: 3/FOUNDER)`,
  );
}

// §c2 · cookie=system-root · isElevated=TRUE ⇒ scope vào membership THẬT với
// VAI THẬT (D458 · Block 2b: KHÔNG còn stamp wsRole 'SYSTEM'; elevated được
// validate cookie theo membership y như non-elevated — cookie=1 là membership
// hợp lệ ⇒ ws-1 với vai thật FOUNDER). Số phận system-root visibility = §1-G.
{
  const r = pickEffectiveWorkspace({
    isElevated: true, cookieWsId: 1, memberships: membershipSysCk, hiddenSlug: HIDDEN,
  });
  assert(
    r.wsId === 1 && r.wsRole === 'FOUNDER',
    `§c2 cookie=1 (system-root) + isElevated=true ⇒ wsId=${r.wsId} wsRole=${r.wsRole} (kỳ vọng: 1/FOUNDER · vai thật, no SYSTEM stamp)`,
  );
}

// §c3 · cookie=ck-team · isElevated=false ⇒ trả ck-team (đường thẳng, không
// bị ảnh hưởng bởi việc user cũng có membership system-root).
{
  const r = pickEffectiveWorkspace({
    isElevated: false, cookieWsId: 3, memberships: membershipSysCk, hiddenSlug: HIDDEN,
  });
  assert(
    r.wsId === 3 && r.wsRole === 'FOUNDER',
    `§c3 cookie=3 (ck-team) + non-SYSTEM ⇒ wsId=${r.wsId} wsRole=${r.wsRole} (kỳ vọng: 3/FOUNDER)`,
  );
}

// §c4 · FALLBACK · cookie=null · membershipSysFirst=[system-root, ck-team]
// ⇒ trả ck-team (thứ 2), KHÔNG phải system-root (thứ 1). Đây là bẫy fallback
// `findFirst(orderBy isDefault desc, createdAt asc)` cũ không lọc.
{
  const r = pickEffectiveWorkspace({
    isElevated: false, cookieWsId: null, memberships: membershipSysFirst, hiddenSlug: HIDDEN,
  });
  assert(
    r.wsId === 3 && r.wsRole === 'STAFF',
    `§c4 cookie=null · [system-root, ck-team] + non-SYSTEM ⇒ wsId=${r.wsId} wsRole=${r.wsRole} (kỳ vọng: 3/STAFF — CHỐNG bẫy fallback không lọc)`,
  );
}

// §c5 · Ca biên: chỉ có membership system-root ⇒ non-SYSTEM ⇒ null (deny).
{
  const r = pickEffectiveWorkspace({
    isElevated: false, cookieWsId: 1, memberships: [membershipSysCk[0]], hiddenSlug: HIDDEN,
  });
  assert(
    r.wsId === null && r.wsRole === null,
    `§c5 non-SYSTEM chỉ có membership system-root ⇒ wsId=${r.wsId} wsRole=${r.wsRole} (kỳ vọng: null/null — deny fail-safe)`,
  );
}

// §c6 · Ca biên: cookie rỗng + isElevated=true + 0 membership ⇒ {null, null}
// (D458 · Block 2b: elevated KHÔNG còn wsRole 'SYSTEM' · deny fail-safe khi
// không giải được workspace — không có membership ⇒ không có vai).
{
  const r = pickEffectiveWorkspace({
    isElevated: true, cookieWsId: null, memberships: [], hiddenSlug: HIDDEN,
  });
  assert(
    r.wsId === null && r.wsRole === null,
    `§c6 isElevated=true · cookie=null · 0 membership ⇒ wsId=${r.wsId} wsRole=${r.wsRole} (kỳ vọng: null/null · no SYSTEM stamp)`,
  );
}

console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);
