// K12 · ẨN `system-root` KHỎI CHẾ ĐỘ FOUNDER (2026-08-16 · D97).
//
// Vấn đề: nút chọn workspace lấy membership của chính user; hôm nay Founder
// khác KHÔNG là thành viên `system-root` nên không thấy — nhưng đó là MAY MẮN,
// KHÔNG PHẢI CƠ CHẾ. Thêm nhầm 1 người vào system-root ⇒ rò thật, không gì
// chặn. Và với Jason, thấy workspace "System" khi đang ở chế độ Founder là
// NHOÈ RANH GIỚI D68 (D45 · D46).
//
// K12 bảo vệ bằng CƠ CHẾ: `system-root` chỉ hiện khi `isSystem=true`.
//
// Guard 4 nhóm:
//   (a) HÀNH VI trên `.mjs` thật (luật 8d) — helper lọc + 4 ca kịch bản.
//   (b) ÂM: không component nào tự lọc `system-root` như LỚP BẢO VỆ DUY NHẤT
//       — lọc phía client thì payload vẫn đi qua dây (mở devtools là thấy).
//   (c) ÂM: chuỗi 'system-root' không gõ lại trong src/ ngoài `lpp-token.ts`,
//       trừ vùng cấm RULE-0 `src/app/api/lpp/**` (K12 KHÔNG được đụng).
//   (d) DƯƠNG: WorkspaceSwitcher có nhánh danh sách rỗng + văn bản + lối đi.
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều — dán RAW ĐỎ + XANH trong ship
// report. Restore bằng `cp` từ scratchpad backup — CẤM `git checkout --`.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Import HELPER THUẦN trực tiếp (RULE 8d) — không mirror inline.
import {
  isWorkspaceVisible,
  filterVisibleWorkspaces,
} from '../src/lib/workspace-visibility.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const HIDDEN = 'system-root';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

console.log('\n▶ kt/K12 · ẨN system-root KHỎI FOUNDER guard');

// ─── (a) HÀNH VI trên helper thuần .mjs ──────────────────────────────────────
console.log('\n▪ (a) HÀNH VI · helper thuần .mjs · 4 kịch bản');

// (a1) isSystem=false ⇒ danh sách KHÔNG chứa system-root.
{
  const memberships = [
    { workspace: { id: 1, slug: HIDDEN, name: 'System' }, role: 'FOUNDER', isDefault: false },
    { workspace: { id: 2, slug: 'ck-team', name: 'CK Team' }, role: 'FOUNDER', isDefault: true },
    { workspace: { id: 3, slug: 'group-b', name: 'Group B' }, role: 'LEADER', isDefault: false },
  ];
  const visible = filterVisibleWorkspaces(memberships, (m) => m.workspace.slug, {
    isSystem: false, hiddenSlug: HIDDEN,
  });
  const slugs = visible.map((m) => m.workspace.slug).sort();
  assert(
    !slugs.includes(HIDDEN),
    `(a1) Founder mode: bảng chọn KHÔNG chứa '${HIDDEN}' (thấy: ${JSON.stringify(slugs)})`,
  );
  assert(
    slugs.length === 2 && slugs[0] === 'ck-team' && slugs[1] === 'group-b',
    `(a1) Founder mode: giữ lại 2 workspace thật, đúng slug`,
  );
}

// (a2) isSystem=true ⇒ danh sách CÓ system-root + đầy đủ mọi workspace.
{
  const memberships = [
    { workspace: { id: 1, slug: HIDDEN, name: 'System' }, role: 'FOUNDER', isDefault: false },
    { workspace: { id: 2, slug: 'ck-team', name: 'CK Team' }, role: 'FOUNDER', isDefault: true },
    { workspace: { id: 3, slug: 'group-b', name: 'Group B' }, role: 'LEADER', isDefault: false },
  ];
  const visible = filterVisibleWorkspaces(memberships, (m) => m.workspace.slug, {
    isSystem: true, hiddenSlug: HIDDEN,
  });
  const slugs = visible.map((m) => m.workspace.slug).sort();
  assert(
    slugs.includes(HIDDEN),
    `(a2) SYSTEM mode: bảng chọn CHỨA '${HIDDEN}' (D45 · Mastermind nhìn xuyên)`,
  );
  assert(
    slugs.length === 3,
    `(a2) SYSTEM mode: giữ NGUYÊN đủ 3 workspace (thấy ${slugs.length})`,
  );
}

// (a3) Đang đứng trong system-root + tụt quyền ⇒ helper loại system-root ra
// khỏi bảng chọn ⇒ resolveActiveWorkspace fallback về workspace thật đầu tiên
// (mô phỏng: nếu memberships lọc còn ≥1 phần tử thì fallback OK).
{
  const memberships = [
    { workspace: { id: 1, slug: HIDDEN, name: 'System' }, role: 'FOUNDER', isDefault: false },
    { workspace: { id: 2, slug: 'ck-team', name: 'CK Team' }, role: 'FOUNDER', isDefault: true },
  ];
  const visible = filterVisibleWorkspaces(memberships, (m) => m.workspace.slug, {
    isSystem: false, hiddenSlug: HIDDEN,
  });
  const preferred = visible.find((m) => m.isDefault) || visible[0];
  assert(
    preferred && preferred.workspace.slug === 'ck-team',
    `(a3) Tụt quyền: fallback về workspace thật đầu tiên ('ck-team'), KHÔNG kẹt lại '${HIDDEN}'`,
  );
}

// (a4) Không có workspace thật ⇒ trạng thái rỗng, KHÔNG trỏ ngược về
// system-root (chống vòng lặp — [[project_workspace_redirect_loop_shipped]]).
{
  const memberships = [
    { workspace: { id: 1, slug: HIDDEN, name: 'System' }, role: 'FOUNDER', isDefault: false },
  ];
  const visible = filterVisibleWorkspaces(memberships, (m) => m.workspace.slug, {
    isSystem: false, hiddenSlug: HIDDEN,
  });
  assert(
    visible.length === 0,
    `(a4) Chỉ có membership system-root: sau lọc phải rỗng (trạng thái "chưa có workspace"), thấy ${visible.length}`,
  );
  const preferred = visible.find((m) => m.isDefault) || visible[0];
  assert(
    preferred === undefined,
    `(a4) Không có phần tử fallback ⇒ không lối đá ngược về '${HIDDEN}' (không vòng lặp)`,
  );
}

// (a5) isWorkspaceVisible atomic — bit cuối cùng của cơ chế.
assert(
  isWorkspaceVisible(HIDDEN, { isSystem: false, hiddenSlug: HIDDEN }) === false,
  `(a5) isWorkspaceVisible('${HIDDEN}', !isSystem) === false`,
);
assert(
  isWorkspaceVisible(HIDDEN, { isSystem: true, hiddenSlug: HIDDEN }) === true,
  `(a5) isWorkspaceVisible('${HIDDEN}', isSystem) === true`,
);
assert(
  isWorkspaceVisible('ck-team', { isSystem: false, hiddenSlug: HIDDEN }) === true,
  `(a5) isWorkspaceVisible('ck-team', !isSystem) === true (không ảnh hưởng workspace khác)`,
);

// ─── (b) ÂM: KHÔNG lọc phía CLIENT như lớp bảo vệ duy nhất ───────────────────
console.log('\n▪ (b) ÂM · không component client tự lọc system-root (lọc client = giả bảo mật)');

const SWITCHER_PATH = join(ROOT, 'src/components/WorkspaceSwitcher.tsx');
const WS_CLIENT_PATH = join(ROOT, 'src/app/(dash)/workspaces/WorkspacesClient.tsx');

const switcherCode = stripComments(readFileSync(SWITCHER_PATH, 'utf8'));
const wsClientCode = stripComments(readFileSync(WS_CLIENT_PATH, 'utf8'));

for (const [name, code] of [
  ['WorkspaceSwitcher.tsx', switcherCode],
  ['WorkspacesClient.tsx',  wsClientCode],
]) {
  assert(
    !/['"]system-root['"]/.test(code),
    `${name}: KHÔNG chứa literal 'system-root' (không lọc phía client)`,
  );
  assert(
    !/\bSYSTEM_ROOT_SLUG\b/.test(code),
    `${name}: KHÔNG import SYSTEM_ROOT_SLUG (không dùng để tự lọc — server đã lọc)`,
  );
}

// ─── (c) ÂM: chuỗi 'system-root' không gõ lại trong src/ ─────────────────────
// Whitelist: src/lib/lpp-token.ts (định nghĩa hằng)
//          + src/app/api/lpp/** (RULE-0 · vùng cấm K12, không được refactor)
console.log('\n▪ (c) ÂM · chuỗi \'system-root\' chỉ được gõ trong lpp-token.ts (RULE-3)');

function walkSrc(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walkSrc(p, acc);
    else if (/\.(tsx?|mjs|d\.mts)$/.test(name)) acc.push(p);
  }
  return acc;
}

const SRC_DIR = join(ROOT, 'src');
const LITERAL_RE = /['"]system-root['"]/;
const allowedRel = new Set([
  ['src', 'lib', 'lpp-token.ts'].join(sep),
]);
const rule0Prefix = ['src', 'app', 'api', 'lpp'].join(sep) + sep;

const violations = [];
for (const abs of walkSrc(SRC_DIR)) {
  const rel = relative(ROOT, abs);
  if (allowedRel.has(rel)) continue;
  if (rel.startsWith(rule0Prefix)) continue; // RULE-0: K12 không được đụng
  const src = readFileSync(abs, 'utf8');
  if (LITERAL_RE.test(src)) violations.push(rel.replace(/\\/g, '/'));
}
assert(
  violations.length === 0,
  `(c) 0 file gõ lại 'system-root' ngoài lpp-token.ts và vùng RULE-0 api/lpp/** (thấy: ${violations.join(' · ') || '(rỗng)'})`,
);

// ─── (d) DƯƠNG: WorkspaceSwitcher có empty state + text + lối đi ─────────────
console.log('\n▪ (d) DƯƠNG · WorkspaceSwitcher: nhánh danh sách rỗng có text + lối đi');

// Empty state có điều kiện items.length === 0 (không phải chỉ dựa vào activeId)
assert(
  /items\.length\s*===\s*0/.test(switcherCode),
  `(d1) WorkspaceSwitcher: có nhánh items.length === 0 trong menu (không chỉ activeId)`,
);
// Nhánh empty có văn bản giải thích (chứa từ khoá "member" hoặc "invite" hoặc "Setup").
assert(
  /(chưa\s+là\s+member|Setup\s+workspace|liên\s+hệ\s+Founder)/i.test(switcherCode),
  `(d2) WorkspaceSwitcher: empty state có văn bản giải thích tình trạng + lối đi`,
);
// Lối đi tiếp: nút "Setup workspace" (D97 giữ nguyên chữ này, không đổi sang "No Workspace Available")
assert(
  /Setup\s+workspace/.test(switcherCode),
  `(d3) WorkspaceSwitcher: giữ chữ 'Setup workspace' (D97 · nói LÀM GÌ TIẾP hơn là chỉ báo tình trạng)`,
);

console.log('');
console.log('==================================');
console.log(`  ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
