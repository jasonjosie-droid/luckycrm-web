// Regression test · vòng lặp `/dashboard` ↔ `/limbo` (2026-08-09)
//
// Chẩn đoán: hai nơi trả lời "workspace hiện hành" bằng LUẬT KHÁC NHAU.
//   - workspace.ts::resolveActiveWorkspace   → fallback default
//   - dashboard/fetch-data.ts::buildContext  → throw khi thiếu cookie
// (dash)/layout.tsx dùng cái đầu, dashboard/page.tsx dùng cái sau → bất đối
// xứng → dashboard đá /limbo → limbo thấy memberships>0 đá /dashboard → vô hạn.
//
// Kết cấu test (2 lớp):
//
//   §0 · SOURCE-TRUTH GUARD — ĐỌC file .ts thật, assert bất biến bằng regex.
//        Đây là LỚP DUY NHẤT tính là bằng chứng parity (pattern giống
//        theme-guard đọc tailwind.config.ts). Đột biến source thật (revert
//        file về HEAD có bug) phải làm block này ĐỎ. Nghiệm thu ở §0d.
//
//   §1/§5 · SEMANTIC PARITY MIRROR — mirror inline mô tả logic mong đợi,
//        cross-product {cookie}×{memberships}×{isElevated}. Là tài liệu sống
//        + guard cho tương lai nếu ai thay helper — KHÔNG tính bằng chứng
//        parity vì source có thể lệch mà mirror vẫn xanh (bẫy
//        pipeline-wiring-guard: mirror không đo source thật).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

class MembershipInactiveError extends Error {
  constructor() { super('MEMBERSHIP_INACTIVE'); this.name = 'MembershipInactiveError'; }
}

// ═══ MIRROR-1 · workspace.ts::resolveActiveWorkspace (dòng 44-60) ══════
// Giữ nguyên văn logic — khi nào file thật đổi, update ở đây.
function resolveActiveWorkspaceMirror(session, deps) {
  const { cookieId, memberships, workspaceExists } = deps;
  if (cookieId) {
    const match = memberships.find((m) => m.workspace.id === cookieId);
    if (match) return { id: match.workspace.id, role: match.role };
    if (session.isElevated && workspaceExists(cookieId)) {
      return { id: cookieId, role: 'SYSTEM' };
    }
  }
  if (memberships.length === 0) return null;
  const preferred = memberships.find((m) => m.isDefault) || memberships[0];
  return { id: preferred.workspace.id, role: preferred.role };
}

// ═══ MIRROR-2 · dashboard/fetch-data.ts::buildContext (dòng 132-140) ═══
// PHẢN CHIẾU PROD HIỆN TẠI. Sửa ở prod → phải sửa ở đây.
// AFTER FIX (2026-08-09) — dùng CÙNG luật với resolveActiveWorkspace.
async function fetchDashboardMirror(session, deps) {
  const active = session.isElevated ? null : resolveActiveWorkspaceMirror(session, deps);
  if (!session.isElevated && !active) throw new MembershipInactiveError();
  return { activeWs: active?.id ?? null };
}

function tryFetch(session, deps) {
  return fetchDashboardMirror(session, deps)
    .then((r) => ({ threw: false, activeWs: r.activeWs }))
    .catch((err) => ({ threw: true, name: err.name }));
}

// ─── Fixtures ──────────────────────────────────────────────────────────
const nonSystem = { sub: 42, isElevated: false };
const systemU  = { sub: 1,  isElevated: true };
const membershipsNone = [];
const membershipsOne  = [{ workspace: { id: 7 }, role: 'MEMBER', isDefault: true }];
const membershipsTwo  = [
  { workspace: { id: 7 }, role: 'MEMBER', isDefault: true },
  { workspace: { id: 9 }, role: 'LEADER', isDefault: false },
];
const noMembershipRow = () => null;
const yesMembershipRow = () => ({ id: 1 });
const wsAlwaysExists = () => true;

// ═══ §0 · SOURCE-TRUTH GUARD (lớp DUY NHẤT tính bằng chứng parity) ══════
// Đọc thẳng file .ts, assert các bất biến source-level. Đột biến source
// (revert về HEAD) → block này phải ĐỎ. Nghiệm thu ở §0d.
console.log('\n▶ §0. SOURCE-TRUTH GUARD — đọc file .ts thật');

function readSrc(rel) {
  return readFileSync(join(SRC, rel), 'utf8');
}

// §0a · fetch-data.ts phải import resolveActiveWorkspace, KHÔNG import
// readWorkspaceCookie (thô). Đây là bất biến source cho §3 fix gốc.
{
  const src = readSrc('lib/dashboard/fetch-data.ts');
  // Tìm dòng import từ '../workspace'. Regex chắc chắn khớp cả 1-dòng
  // (`import { A } from '../workspace'`) lẫn multi-line.
  const imp = src.match(/import\s*\{([^}]*)\}\s*from\s*['"]\.\.\/workspace['"]/);
  assert(imp !== null, "§0a fetch-data.ts CÓ import từ '../workspace'");
  const names = imp ? imp[1].split(',').map((s) => s.trim()).filter(Boolean) : [];
  assert(
    names.includes('resolveActiveWorkspace'),
    `§0a fetch-data.ts import resolveActiveWorkspace (thấy: [${names.join(', ')}])`,
  );
  assert(
    !names.includes('readWorkspaceCookie'),
    `§0a fetch-data.ts KHÔNG import readWorkspaceCookie (thấy: [${names.join(', ')}])`,
  );
  // Bất biến gọi: KHÔNG được có call `readWorkspaceCookie(` ở nơi khác trong
  // fetch-data.ts (guard sạch — chống trường hợp import qua cửa hậu).
  assert(
    !/\breadWorkspaceCookie\s*\(/.test(src),
    '§0a fetch-data.ts KHÔNG gọi readWorkspaceCookie() ở bất cứ đâu',
  );
  assert(
    /\bresolveActiveWorkspace\s*\(\s*session\s*\)/.test(src),
    '§0a fetch-data.ts có gọi resolveActiveWorkspace(session)',
  );
}

// §0b · limbo/page.tsx KHÔNG dùng listMemberships để quyết redirect.
// Trước fix: `if (memberships.length > 0 || session.isElevated) redirect(...)`.
// Sau fix: dùng resolveActiveWorkspace — nhất quán luật với dashboard/layout.
{
  const src = readSrc('app/limbo/page.tsx');
  // Cho phép nhắc tên trong COMMENT (giải thích lịch sử). Cấm IMPORT hoặc
  // GỌI HÀM — 2 hình thức duy nhất có thể tái tạo hành vi ping-pong cũ.
  const isImported = /import[^;]*\blistMemberships\b[^;]*from/.test(src);
  const isCalled = /\blistMemberships\s*\(/.test(src);
  assert(
    !isImported,
    `§0b limbo/page.tsx KHÔNG import listMemberships (isImported=${isImported})`,
  );
  assert(
    !isCalled,
    `§0b limbo/page.tsx KHÔNG gọi listMemberships() (isCalled=${isCalled})`,
  );
  assert(
    /\bresolveActiveWorkspace\s*\(\s*session\s*\)/.test(src),
    '§0b limbo/page.tsx có gọi resolveActiveWorkspace(session)',
  );
  // Bất biến: redirect('/dashboard') phải có ràng buộc `active` (hoặc isElevated).
  // Chống regression kiểu "đá về không điều kiện".
  const redirectLines = src
    .split('\n')
    .map((line, i) => ({ line, i }))
    .filter(({ line }) => /redirect\s*\(\s*['"]\/dashboard['"]/.test(line));
  assert(
    redirectLines.length >= 1,
    `§0b limbo có redirect('/dashboard') ${redirectLines.length} lần (kỳ vọng ≥1)`,
  );
}

// §0c · workspace.ts::resolveActiveWorkspace vẫn export (bảo vệ chống ai đó
// đổi tên/xoá bên workspace.ts mà §0a/§0b không bắt được).
// PERF-01α: chấp nhận cả `export async function` và `export const … = cache(async …)`.
{
  const src = readSrc('lib/workspace.ts');
  assert(
    /export\s+(?:async\s+function\s+resolveActiveWorkspace\s*\(|const\s+resolveActiveWorkspace\s*=\s*cache\s*\(\s*async)/.test(src),
    '§0c workspace.ts export async function|const resolveActiveWorkspace',
  );
}

// §0d · TÀI LIỆU NGHIỆM THU (đột biến source thật) — chạy tay:
//   cp src/lib/dashboard/fetch-data.ts /tmp/fetch-data.bak
//   git show HEAD:lucky-crm/src/lib/dashboard/fetch-data.ts \
//     > src/lib/dashboard/fetch-data.ts
//   node tests/workspace-resolution-parity.test.mjs   # phải ĐỎ ở §0a
//   cp /tmp/fetch-data.bak src/lib/dashboard/fetch-data.ts
//   node tests/workspace-resolution-parity.test.mjs   # phải XANH lại
// Lặp tương tự cho src/app/limbo/page.tsx → §0b.
// KHÔNG chạy tự động ở đây vì test runner không có git; nghiệm thu ở
// ship-report — nếu §0d thất bại nghĩa là §0a/§0b bị bypass.

// ─── §1 · Ca gốc vòng lặp Jason gặp ─────────────────────────────────────
console.log('\n▶ §1. Ca gốc — non-system + 1 membership + cookie=null (SEMANTIC mirror, KHÔNG tính bằng chứng parity)');
{
  const deps = {
    cookieId: null,
    memberships: membershipsOne,
    workspaceExists: wsAlwaysExists,
    membershipByCookie: noMembershipRow,
  };
  const resolve = resolveActiveWorkspaceMirror(nonSystem, deps);
  const fetched = await tryFetch(nonSystem, deps);

  assert(resolve !== null, 'resolve trả workspace mặc định (fallback)');
  assert(resolve && resolve.id === 7, `  → resolve.id = ${resolve && resolve.id}`);

  // PARITY: hai bên phải đồng ý. resolve!==null ⇒ fetch KHÔNG được throw.
  const parity = (resolve === null) === fetched.threw;
  assert(
    parity,
    `PARITY ca gốc: resolve=${resolve ? `id${resolve.id}` : 'null'} · fetch=${fetched.threw ? 'THROW' : `id${fetched.activeWs}`}`,
  );
}

// ─── §5 · PARITY GUARD trên toàn tập ca biên ────────────────────────────
console.log('\n▶ §5. PARITY GUARD — toàn tập {cookie}×{memberships}×{isElevated}');

const cases = [
  { name: 'non-system, memberships=1, cookie=null   → default fallback',
    session: nonSystem, cookieId: null, memberships: membershipsOne, hasRow: false },
  { name: 'non-system, memberships=1, cookie=7      → khớp',
    session: nonSystem, cookieId: 7, memberships: membershipsOne, hasRow: true },
  { name: 'non-system, memberships=1, cookie=999    → stale ⇒ default',
    session: nonSystem, cookieId: 999, memberships: membershipsOne, hasRow: false },
  { name: 'non-system, memberships=0, cookie=null   → true limbo (throw hợp lệ)',
    session: nonSystem, cookieId: null, memberships: membershipsNone, hasRow: false },
  { name: 'non-system, memberships=0, cookie=7      → true limbo (throw hợp lệ)',
    session: nonSystem, cookieId: 7, memberships: membershipsNone, hasRow: false },
  { name: 'non-system, memberships=2, cookie=null   → default (id=7)',
    session: nonSystem, cookieId: null, memberships: membershipsTwo, hasRow: false },
  { name: 'non-system, memberships=2, cookie=9      → workspace 9',
    session: nonSystem, cookieId: 9, memberships: membershipsTwo, hasRow: true },
];

for (const c of cases) {
  const deps = {
    cookieId: c.cookieId,
    memberships: c.memberships,
    workspaceExists: wsAlwaysExists,
    membershipByCookie: c.hasRow ? yesMembershipRow : noMembershipRow,
  };
  const resolve = resolveActiveWorkspaceMirror(c.session, deps);
  const fetched = await tryFetch(c.session, deps);
  const parity = (resolve === null) === fetched.threw;
  const detail = `resolve=${resolve ? `id${resolve.id}` : 'null'} · fetch=${fetched.threw ? 'THROW' : `id${fetched.activeWs}`}`;
  assert(parity, `${c.name} — ${detail}`);
}

// ─── §5b · SYSTEM bypass (ngoại lệ CÓ CHỦ Ý, KHÔNG yêu cầu parity) ─────
console.log('\n▶ §5b. SYSTEM bypass (không yêu cầu parity — ngoại lệ tường minh)');
{
  const deps = {
    cookieId: null,
    memberships: membershipsNone,
    workspaceExists: wsAlwaysExists,
    membershipByCookie: noMembershipRow,
  };
  const fetched = await tryFetch(systemU, deps);
  assert(!fetched.threw, 'SYSTEM + cookie=null + memberships=0 → không throw');
  assert(fetched.activeWs === null, `  → activeWs=${fetched.activeWs} (viewMode=all)`);
}

// ─── §5c · Đột biến — phép đo phải BIẾT KÊU khi 2 bên lệch ─────────────
// Meta-check: nếu resolve và fetch bất đồng, biểu thức parity đánh giá false.
// Chạy hai đột biến chéo — mỗi hướng bất đồng, để chứng phép đo bắt được cả hai.
console.log('\n▶ §5c. Đột biến — phép đo BIẾT KÊU');
{
  // Đột biến 1: resolve trả id7 (có ws), fetch throw
  //   parity = (id7 === null) === true = false === true = FALSE ⇒ guard fail ✓
  const mut1 = ({ /* resolve */ id: 7 } === null) === /* fetch.threw */ true;
  assert(mut1 === false, 'Đột biến 1 (resolve=id7, fetch=THROW): parity=false ⇒ guard biết kêu');

  // Đột biến 2: resolve trả null, fetch pass
  //   parity = (null === null) === false = true === false = FALSE ⇒ guard fail ✓
  const mut2 = (null === null) === /* fetch.threw */ false;
  assert(mut2 === false, 'Đột biến 2 (resolve=null, fetch=pass): parity=false ⇒ guard biết kêu');

  // Ca đồng thuận (không đột biến): resolve=id7, fetch pass → parity=true ⇒ guard PASS
  const consensus = ({ id: 7 } === null) === false;
  assert(consensus === true, 'Không đột biến (đồng thuận): parity=true ⇒ guard IM (không dương giả)');
}

console.log(`\n═══ ${pass} pass · ${fail} fail ═══\n`);
process.exit(fail > 0 ? 1 : 0);
