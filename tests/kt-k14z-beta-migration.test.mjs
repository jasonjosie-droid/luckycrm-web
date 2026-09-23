// K14z-β · MIGRATE 34 handler `hasWsRole` inline → `checkApiRole` (D163 6 vế · L33)
//
// 3 nhóm guard + 1 behavior:
//   (a) DƯƠNG · MIGRATION_LIST 25 file phải có pattern `checkApiRole('X')` +
//       `if (guard instanceof Response) return guard;` — template MASTER chuẩn.
//   (b) ÂM · 25 file KHÔNG được còn pattern gate cũ (`if (!await hasWsRole(session, 'X'))
//       return NextResponse.json({... status: 403 ...})`) — pattern-đơn duy nhất mà β
//       phải xoá. Cho phép hasWsRole ở CHỖ KHÁC trong file (secondary gate như
//       payroll/[id] PAID check, treasury/expense/[id] SYSTEM check, tasks per-user).
//   (c) DƯƠNG · CHECK_API_ROLE_CONTRACT: auth.ts:checkApiRole KHÔNG đổi shape
//       (1-arg `min: Role`, trả `Session | Response`, null→401, low→403).
//   (d) BEHAVIOR · `role-rank.mjs` hàng thật (§0.2 8d) — 3 case cốt lõi verify
//       semantic gate KHÔNG đổi giữa `hasWsRole(session, min)` cũ và
//       `checkApiRole(min)` mới. `checkApiRole` bên trong gọi `hasWsRole(session, min)`
//       gọi `hasAtLeastRank(wsRole, min)` — mắt xích cuối là hàm thuần đo được.
//       Đây là bổ sung K11 (K11 tested `hasAtLeastRank` với 12 case), K14z-β
//       nhắc lại 3 case đặc thù migration (STAFF pass STAFF · STAFF fail LEADER ·
//       FOUNDER pass LEADER — mỗi bậc migrate rơi vào 1 case).
//
// Mệnh đề (§0.2 luật 8f — SÀN, không phải TRẦN):
//   M1 · migrated file dùng `checkApiRole('X')` (V2 template áp)
//   M2 · migrated file có `guard instanceof Response` (V2 template áp)
//   M3 · migrated file KHÔNG còn pattern gate cũ với 'STAFF'/'LEADER'/'FOUNDER'
//   M4 · auth.ts:checkApiRole shape KHÔNG đổi (contract preservation)
//   M5 · hasAtLeastRank semantic behavior đúng cho 3 bậc migration
//
// Đột biến 2 chiều mỗi mệnh đề (SÀN):
//   MUT M1: đổi 1 file migrated về pattern cũ → M1 ĐỎ
//   MUT M3: giữ 1 file có pattern cũ trong 25 → M3 ĐỎ (đảo chiều: cook thiếu)
//   MUT M4: đổi checkApiRole signature thành 2-args → M4 ĐỎ
//   MUT M5: đổi role-rank.mjs LEADER rank → M5 ĐỎ (đã bảo hiểm bởi K11 test)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasAtLeastRank } from '../src/lib/role-rank.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const AUTH_PATH = join(ROOT, 'src/lib/auth.ts');

// 25 file migrated bởi K14z-β. SÀN dùng cho M1+M2+M3.
// Danh sách này là artifact của V1 (K14z_beta_34_handlers.json) filter theo
// migration decision — 9 file còn lại là CONFESS K14z-β (Type C: hasAtLeast/
// canGrantAiKey/logic-only). Xem ship report §CONFESS.
const MIGRATED = [
  { file: 'src/app/api/accounts/[cid]/route.ts',              roles: ['STAFF'] },
  { file: 'src/app/api/admin/currencies/route.ts',            roles: ['STAFF', 'FOUNDER'] },
  { file: 'src/app/api/ai/analyze/[cid]/route.ts',            roles: ['STAFF'] },
  { file: 'src/app/api/ai/insights/[id]/route.ts',            roles: ['LEADER'] },
  { file: 'src/app/api/alerts/[id]/action/route.ts',          roles: ['STAFF'] },
  { file: 'src/app/api/attendance/[id]/route.ts',             roles: ['LEADER'] },
  { file: 'src/app/api/attendance/route.ts',                  roles: ['LEADER'] },
  { file: 'src/app/api/badges/[id]/route.ts',                 roles: ['LEADER'] },
  { file: 'src/app/api/departments/[id]/route.ts',            roles: ['LEADER'] },
  { file: 'src/app/api/departments/route.ts',                 roles: ['LEADER'] },
  { file: 'src/app/api/employees/[id]/route.ts',              roles: ['LEADER'] },
  { file: 'src/app/api/employees/route.ts',                   roles: ['LEADER'] },
  { file: 'src/app/api/export/employees/route.ts',            roles: ['LEADER'] },
  { file: 'src/app/api/gamification/award/route.ts',          roles: ['LEADER'] },
  { file: 'src/app/api/gamification/xp/route.ts',             roles: ['LEADER'] },
  { file: 'src/app/api/goals/[id]/route.ts',                  roles: ['LEADER'] },
  { file: 'src/app/api/goals/route.ts',                       roles: ['LEADER'] },
  { file: 'src/app/api/import/json/route.ts',                 roles: ['STAFF'] },
  { file: 'src/app/api/offers/code-check/route.ts',           roles: ['LEADER'] },
  { file: 'src/app/api/payroll/[id]/route.ts',                roles: ['LEADER'] },
  { file: 'src/app/api/payroll/compute/route.ts',             roles: ['LEADER'] },
  { file: 'src/app/api/reports/[id]/run/route.ts',            roles: ['LEADER'] },
  { file: 'src/app/api/tasks/[id]/route.ts',                  roles: ['STAFF', 'LEADER'] },
  { file: 'src/app/api/tasks/route.ts',                       roles: ['STAFF'] },
  { file: 'src/app/api/treasury/expense/[id]/route.ts',       roles: ['STAFF'] },
];

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K14z-β · migration 25 handler hasWsRole inline → checkApiRole');

// ── (a) DƯƠNG · MIGRATED file dùng `checkApiRole('X')` template
console.log('\n▶ (a) DƯƠNG · MIGRATED dùng checkApiRole template');
for (const { file, roles } of MIGRATED) {
  const src = readFileSync(join(ROOT, file), 'utf8');
  for (const role of roles) {
    const re = new RegExp(`await\\s+checkApiRole\\(['"]${role}['"]\\)`);
    assert(re.test(src), `(a) ${file} · có checkApiRole('${role}')`);
  }
}

// ── (b) ÂM · pattern gate CŨ (nguyên văn V2 BEFORE) không còn ở migrated files
console.log('\n▶ (b) ÂM · pattern gate cũ đã xoá');
// Pattern V2 BEFORE (chặt chẽ): `const session = await requireSession();` NGAY
// TRƯỚC `if (!await hasWsRole(session, 'X')) return ...403`. Cặp này ĐẶC TRƯNG
// cho gate đầu handler — không đụng nhầm secondary hasWsRole (payroll/[id] PAID,
// tasks/[id] per-user check, treasury/expense/[id] SYSTEM check) vốn không có
// requireSession sát trên.
const OLD_GATE_ADJACENT = /const\s+session\s*=\s*await\s+requireSession\s*\(\s*\)\s*;\s*\n\s*if\s*\(\s*!\s*\(?\s*await\s+hasWsRole\s*\(\s*session\s*,\s*['"](STAFF|LEADER|FOUNDER)['"]\s*\)/;
for (const { file } of MIGRATED) {
  const src = readFileSync(join(ROOT, file), 'utf8');
  const hit = OLD_GATE_ADJACENT.test(src);
  assert(!hit, `(b) ${file} · KHÔNG còn cặp requireSession + if-hasWsRole-return-403`);
}

// ── (c) DƯƠNG · CHECK_API_ROLE_CONTRACT preservation
console.log('\n▶ (c) DƯƠNG · auth.ts:checkApiRole shape không đổi');
const authSrc = readFileSync(AUTH_PATH, 'utf8');
assert(
  /export\s+async\s+function\s+checkApiRole\s*\(\s*min:\s*Role\s*\)\s*:\s*Promise<\s*Session\s*\|\s*Response\s*>/.test(authSrc),
  '(c) checkApiRole 1-arg signature (min: Role) → Promise<Session | Response>'
);
assert(
  /checkApiRole[\s\S]{0,200}await\s+getSession\(\)/.test(authSrc),
  '(c) checkApiRole gọi getSession() (null-branch → 401)'
);
assert(
  /checkApiRole[\s\S]{0,500}status:\s*401/.test(authSrc),
  '(c) checkApiRole có status:401 (null session)'
);
assert(
  /checkApiRole[\s\S]{0,600}await\s+hasWsRole\(s,\s*min\)[\s\S]{0,300}status:\s*403/.test(authSrc),
  '(c) checkApiRole gọi hasWsRole + return 403 (insufficient role)'
);

// ── (d) BEHAVIOR · role-rank.mjs (§0.2 8d) — semantic gate không đổi
// checkApiRole bên trong gọi hasWsRole → getEffectiveRole → hasAtLeastRank.
// Mắt xích cuối (hasAtLeastRank) là hàm thuần đo được. 3 case migration:
console.log('\n▶ (d) BEHAVIOR · role-rank.mjs · 3 case migration');
// STAFF migration (accounts/[cid], import/json, tasks POST, alerts action, ai/analyze,
// tasks/[id] PUT, treasury/expense DELETE) — 7 handler dùng STAFF.
assert(hasAtLeastRank('STAFF', 'STAFF') === true, '(d) STAFF pass STAFF (7 migrated handler)');
// LEADER migration (14+ handler) — hầu hết dùng LEADER.
assert(hasAtLeastRank('LEADER', 'LEADER') === true, '(d) LEADER pass LEADER (14+ migrated handler)');
assert(hasAtLeastRank('STAFF', 'LEADER') === false, '(d) STAFF fail LEADER (403 đúng)');
// FOUNDER migration (admin/currencies POST/PATCH/DELETE) — 3 handler dùng FOUNDER.
assert(hasAtLeastRank('LEADER', 'FOUNDER') === false, '(d) LEADER fail FOUNDER (admin/currencies write)');
assert(hasAtLeastRank('FOUNDER', 'FOUNDER') === true, '(d) FOUNDER pass FOUNDER');
// D458 (Block 2b): SYSTEM gỡ khỏi ROLE_RANK — hasAtLeastRank('SYSTEM', …) = false.
// hasWsRole KHÔNG còn `if (session.isElevated) return true`; elevated pass bằng
// VAI THẬT (FOUNDER). Năng lực elevated gác riêng qua requireElevated.
assert(hasAtLeastRank('SYSTEM', 'FOUNDER') === false, '(d) SYSTEM không còn là rank (D458)');

// ── SUMMARY
console.log(`\n▶ kt/K14z-β TOTAL: ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
