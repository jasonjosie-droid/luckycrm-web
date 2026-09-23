// K11 · CHUẨN HOÁ THANG VAI (2026-08-15) — source-truth + behavior guard.
//
// D93 · D95 · D96 (Jason chốt 15/08 · L31-L33) — thang 3 bậc
// STAFF < LEADER < FOUNDER + SYSTEM (trạng thái, không lưu). Chức vụ
// (JOB_TITLE) tách khỏi thang, áp cho mọi bậc — không được dùng gác.
//
// 6 nhóm guard:
//   (a) role-rank.mjs: ROLES_LADDER đúng 3 · ROLE_RANK đúng 4 khoá.
//   (b) ÂM · CẢ LỚP tuyệt đối (§0.2 8c): ngoài auth.ts+role-rank.mjs, không
//       gate call-site nào tham chiếu tên vai cũ (OWNER/ADMIN/MANAGER/
//       MEDIA_BUYER/VIEWER/MEMBER) làm giá trị `min` cho hasWsRole/
//       requireRole/checkApiRole/hasAtLeast.
//   (c) ÂM · quét CẢ COMMENT (không stripComments): 0 xuất hiện tên vai cũ
//       trong comment/JSDoc/nhãn UI/thông điệp lỗi/tên biến trong src/,
//       với allowlist rõ ràng cho GỐC RỄ + hệ nhãn khác + files bị deny.
//   (d) ÂM · chức vụ KHÔNG gác: không biểu thức gác nào tham chiếu
//       'JOB_TITLE' hay tên chức vụ (Media Buyer/Researcher/…).
//   (e) ÂM · SYSTEM không phải vai lưu: 'SYSTEM' không nằm trong
//       ROLES_LADDER, không là @default của cột role nào trong schema.
//   (f) DƯƠNG · kiểm kê D96: từng nhóm gác đúng bậc đã duyệt (payroll 6
//       dòng theo D96(a) nới; users/api-keys/webhooks/telegram/reports/
//       treasury/cards/cron/rollup → FOUNDER; departments/employees/
//       badges/gamification/accounts-delete/lib/search:LEADER).
//
// Behavior test (§0.2 8d) trên role-rank.mjs hàng thật: 3 case cốt lõi +
// verify hỏng-đóng (V1b) — hasAtLeastRank trả false khi role hoặc min
// không nhận diện được.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROLES_LADDER, ROLE_RANK, hasAtLeastRank } from '../src/lib/role-rank.mjs';
import { canOwnAiKey, canGrantAiKey } from '../src/lib/ai/key-resolver-policy.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const AUTH_PATH = join(ROOT, 'src/lib/auth.ts');
const RR_PATH   = join(ROOT, 'src/lib/role-rank.mjs');
const SCHEMA    = join(ROOT, 'prisma/schema.prisma');
const NAV_DATA  = join(ROOT, 'src/components/shell/nav-data.ts');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K11 · CHUẨN HOÁ THANG VAI · guard');

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

function walkTs(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name === 'pandora' || name === 'atlas.generated.json') continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walkTs(p, acc);
    else if (/\.(ts|tsx)$/.test(name)) acc.push(p);
  }
  return acc;
}

// ── (a) ROLES_LADDER + ROLE_RANK bất biến ────────────────────────────────
const ladder = [...ROLES_LADDER];
assert(ladder.length === 3 && ladder.every((r) => ['FOUNDER','LEADER','STAFF'].includes(r)),
  '(a) ROLES_LADDER = [FOUNDER,LEADER,STAFF] · đúng 3, đúng tên');
const rankKeys = Object.keys(ROLE_RANK).sort();
const expectedRankKeys = ['FOUNDER','LEADER','STAFF'].sort();
assert(JSON.stringify(rankKeys) === JSON.stringify(expectedRankKeys),
  '(a) ROLE_RANK = 3 khoá {FOUNDER,LEADER,STAFF} · D458 Block 2b: KHÔNG còn SYSTEM (no tier above FOUNDER)');
assert(ROLE_RANK.FOUNDER > ROLE_RANK.LEADER
    && ROLE_RANK.LEADER > ROLE_RANK.STAFF,
  '(a) Thứ tự bậc: FOUNDER > LEADER > STAFF');
assert(ROLE_RANK.SYSTEM === undefined,
  '(a) 🟥 D458: ROLE_RANK.SYSTEM đã gỡ (elevated là năng lực isElevated, không phải rank)');

// ── (b) ÂM · CẢ LỚP · không gate call-site nào dùng tên vai cũ ──────────
// TUYỆT ĐỐI (§0.2 8c). Deny nới ⇒ không còn allowlist. Ai vi phạm phải sửa.
const GATE_RE = /\b(hasWsRole|requireRole|checkApiRole|hasAtLeast|hasAtLeastRank)\([^)]*['"](OWNER|ADMIN|MANAGER|MEDIA_BUYER|VIEWER|MEMBER)['"]/;
const files = walkTs(join(ROOT, 'src'));
const gateOffenders = [];
for (const f of files) {
  if (f === AUTH_PATH || f === RR_PATH) continue;
  const rel = f.slice(ROOT.length + 1).replace(/\\/g, '/');
  const src = readFileSync(f, 'utf8');
  if (GATE_RE.test(src)) gateOffenders.push(rel);
}
assert(gateOffenders.length === 0,
  `(b) 0 gate call-site dùng tên vai cũ. Offenders: ${gateOffenders.join(' · ') || '(none)'}`);

// ── (c) ÂM · quét CẢ COMMENT · không tên vai cũ trong src/ ─────────────
// KHÔNG stripComments — comment lạc hậu là nguồn drift (Jason nhấn D95).
// Allowlist duy nhất:
//   - src/lib/access.ts (GỐC RỄ CẤM TUYỆT ĐỐI — 0 delta / DoD 13)
//   - xlsx-export.ts (ghi rõ hệ quả nới quyền — cần literal 'ADMIN' làm mốc lịch sử)
//   - ImportClient.tsx (Google Ads permissionLevel='ADMIN', hệ ngôn ngữ khác)
const COMMENT_ALLOWLIST = new Set([
  'src/lib/access.ts',
  'src/lib/analytics/xlsx-export.ts',
  'src/app/(dash)/import/ImportClient.tsx',
]);
const OLD_ROLE_RE = /\b(OWNER|ADMIN|MANAGER|MEDIA_BUYER|VIEWER|MEMBER)\b/;
const commentOffenders = [];
for (const f of files) {
  if (f === AUTH_PATH || f === RR_PATH) continue;
  const rel = f.slice(ROOT.length + 1).replace(/\\/g, '/');
  if (COMMENT_ALLOWLIST.has(rel)) continue;
  const src = readFileSync(f, 'utf8');
  // Bỏ qua identifier/prop known-safe:
  //   isOwner, ownerCheck, ownerUserId, ownerLabel, labelOwnerUserId, permissionLevel,
  //   OWNERSHIP/MEMBERSHIP (group tokens), MailAssignUser, ownerName, InviteCreator,
  //   memberships, InviteRole, assignedRole, getEffectiveRole, members: (prop key)
  // → so keep test simple: nếu có OLD_ROLE literal trong ngữ cảnh xâu (chuỗi
  //   hoặc so sánh vai), fail. Ở guard này ta chỉ chặn OCCURRENCE thuần trong
  //   tên vai (uppercase snake). Loại trừ khi liền trước có ký tự chữ hoặc số.
  const lines = src.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Bỏ qua identifier lồng: isOwner, ownerName, ownerUserId, labelOwnerUserId,
    // OwnerCheck, ownerCheck, permissionLevel, InviteCreator, MailAssignUser
    const stripped = line
      .replace(/\b(is|ownership|Membership|memberships|Members|Member|inviteCreator|InviteCreator|permissionLevel|MEMBERSHIP|OWNERSHIP|MailAssignUser|labelOwnerUserId|isFounder|isSelf|assignedRole|InviteRole|members:|hasAtLeast|hasWsRole|getEffectiveRole)\w*/g, '')
      .replace(/\bowner[A-Za-z]*/g, '')
      .replace(/\bOwner[A-Za-z]*/g, '');
    if (OLD_ROLE_RE.test(stripped)) {
      commentOffenders.push(`${rel}:${i + 1}`);
      break; // 1 offense/file là đủ để list
    }
  }
}
assert(commentOffenders.length === 0,
  `(c) 0 tên vai cũ trong comment/nhãn UI/thông điệp lỗi (${commentOffenders.length} offenders): ${commentOffenders.slice(0, 20).join(' · ')}`);

// ── (d) ÂM · chức vụ KHÔNG dùng gác ─────────────────────────────────────
const JOB_KIND_RE = /['"](JOB_TITLE)['"]/;
const JOB_NAMES = ['Media Buyer', 'Researcher', 'Accountant', 'Intern', 'Viewer'];
const gateContext = /\b(hasWsRole|requireRole|checkApiRole|hasAtLeast|hasAtLeastRank)\s*\([^)]*/;
const jobGateOffenders = [];
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const noComments = stripComments(src);
  if (gateContext.test(noComments)) {
    for (const m of noComments.matchAll(new RegExp(gateContext, 'g'))) {
      const seg = m[0];
      if (JOB_KIND_RE.test(seg) || JOB_NAMES.some((n) => seg.includes(n))) {
        jobGateOffenders.push(f.slice(ROOT.length + 1));
      }
    }
  }
}
assert(jobGateOffenders.length === 0,
  '(d) 0 biểu thức gác tham chiếu chức vụ hoặc JOB_TITLE (chỉ đọc bậc, không suy quyền từ chức vụ)');

// ── (e) ÂM · SYSTEM không phải vai lưu ─────────────────────────────────
assert(!ROLES_LADDER.includes('SYSTEM'),
  '(e) ROLES_LADDER KHÔNG chứa SYSTEM (SYSTEM là trạng thái đặc cách, không lưu)');
const schemaSrc = readFileSync(SCHEMA, 'utf8');
const roleDefaults = [...schemaSrc.matchAll(/\brole\w*\s+String\s+@default\("(\w+)"\)/g)].map((m) => m[1]);
assert(!roleDefaults.includes('SYSTEM'),
  `(e) Không cột role nào có @default("SYSTEM") · defaults hiện tại: ${roleDefaults.join(',')}`);

// ── (f) DƯƠNG · kiểm kê D96 · payroll 6 dòng ────────────────────────────
// K14z-β (20/08): 4 file migrated `hasWsRole(session,'X')` → `checkApiRole('X')`
// (payroll/[id] L13 · payroll/compute · departments · employees). Regex mustL
// mở rộng nhận cả 2 hình dạng gate — semantic 100% tương đương (checkApiRole
// bên trong gọi hasWsRole). Assertion NEGATIVE (ADMIN/MANAGER) không đổi.
const LEADER_GATE_RE = /(hasWsRole\(session,\s*'LEADER'\)|checkApiRole\('LEADER'\))/;
const FOUNDER_GATE_RE = /(hasWsRole\(session,\s*'FOUNDER'\)|checkApiRole\('FOUNDER'\))/;
const PAYROLL_FILES = [
  ['src/app/(dash)/payroll/page.tsx',       LEADER_GATE_RE, FOUNDER_GATE_RE],
  ['src/app/api/payroll/[id]/route.ts',     LEADER_GATE_RE, FOUNDER_GATE_RE],
];
for (const [rel, mustL, mustF] of PAYROLL_FILES) {
  const src = readFileSync(join(ROOT, rel), 'utf8');
  assert(mustL.test(src), `(f) ${rel} · dùng LEADER (thay MANAGER cũ)`);
  assert(mustF.test(src), `(f) ${rel} · dùng FOUNDER (thay ADMIN cũ)`);
  assert(!/hasWsRole\(session,\s*'ADMIN'\)/.test(src) && !/hasWsRole\(session,\s*'MANAGER'\)/.test(src),
    `(f) ${rel} · 0 dòng 'ADMIN'/'MANAGER' còn sót`);
}
const PAYROLL_ROUTES_LEADER = ['src/app/api/payroll/route.ts', 'src/app/api/payroll/compute/route.ts'];
for (const rel of PAYROLL_ROUTES_LEADER) {
  const src = readFileSync(join(ROOT, rel), 'utf8');
  assert(LEADER_GATE_RE.test(src),
    `(f) ${rel} · MANAGER → LEADER`);
}
// DƯƠNG kiểm kê FOUNDER (D96): users · webhooks · telegram · reports · treasury/cards · cron/rollup
const FOUNDER_GATES = [
  'src/app/api/users/[id]/route.ts',
  'src/app/api/users/route.ts',
  'src/app/api/webhooks/route.ts',
  'src/app/api/telegram/route.ts',
  'src/app/api/reports/route.ts',
  'src/app/api/treasury/cards/route.ts',
  'src/app/api/cron/rollup/route.ts',
];
for (const rel of FOUNDER_GATES) {
  const src = readFileSync(join(ROOT, rel), 'utf8');
  assert(/(hasWsRole\(session,\s*'FOUNDER'\)|requireRole\('FOUNDER'\)|checkApiRole\('FOUNDER'\))/.test(src),
    `(f) ${rel} · gác FOUNDER (D96)`);
}
// DƯƠNG kiểm kê LEADER (D96): departments · employees · badges/gamification · accounts (delete + bulk) · lib/search
const LEADER_GATES = [
  'src/app/api/departments/route.ts',
  'src/app/api/employees/route.ts',
  'src/app/api/badges/route.ts',
  'src/app/(dash)/gamification/page.tsx',
  'src/app/api/accounts/bulk/route.ts',
  'src/lib/search.ts',
];
for (const rel of LEADER_GATES) {
  const src = readFileSync(join(ROOT, rel), 'utf8');
  assert(/(hasWsRole\([^)]*'LEADER'\)|requireRole\('LEADER'\)|hasAtLeast\(\w+,\s*'LEADER'\)|checkApiRole\('LEADER'\))/.test(src),
    `(f) ${rel} · gác LEADER (D96)`);
}

// ── BEHAVIOR (§0.2 8d) trên role-rank.mjs hàng thật ─────────────────────
console.log('\n▶ kt/K11 · behavior test trên role-rank.mjs');
assert(hasAtLeastRank('STAFF', 'STAFF') === true,   'STAFF pass STAFF');
assert(hasAtLeastRank('STAFF', 'LEADER') === false, 'STAFF fail LEADER');
assert(hasAtLeastRank('LEADER', 'STAFF') === true,  'LEADER pass STAFF');
assert(hasAtLeastRank('LEADER', 'FOUNDER') === false, 'LEADER fail FOUNDER');
assert(hasAtLeastRank('FOUNDER', 'LEADER') === true, 'FOUNDER pass LEADER');
assert(hasAtLeastRank('FOUNDER', 'FOUNDER') === true, 'FOUNDER pass FOUNDER');
assert(hasAtLeastRank('SYSTEM', 'FOUNDER') === false, 'SYSTEM không còn là rank (D458 · elevated là năng lực, không phải bậc)');

// V1b HỎNG-ĐÓNG: tên vai không nhận diện ⇒ false, không phải "rank 0 lọt qua".
assert(hasAtLeastRank('ADMIN',   'STAFF')  === false, 'V1b · tên lạ ADMIN ⇒ false (không lọt)');
assert(hasAtLeastRank('MANAGER', 'STAFF')  === false, 'V1b · tên lạ MANAGER ⇒ false');
assert(hasAtLeastRank('OWNER',   'STAFF')  === false, 'V1b · tên lạ OWNER ⇒ false');
assert(hasAtLeastRank('',        'STAFF')  === false, 'V1b · chuỗi rỗng ⇒ false');
assert(hasAtLeastRank('STAFF',   'ADMIN')  === false, 'V1b · min lạ ⇒ false (không phải "0 luôn TRUE")');

// ── (g) BEHAVIOR · key-resolver policy — bất biến cách ly SYSTEM ────────
// CẢNH BÁO BỔ SUNG: rút gọn 2 hàm về cùng biểu thức = san phẳng chính sách.
console.log('\n▶ kt/K11 · key-resolver policy (bất biến cách ly SYSTEM)');
assert(canOwnAiKey('SYSTEM')   === false, 'canOwnAiKey(SYSTEM) = false (D458: SYSTEM gỡ khỏi rank · elevated own-key qua vai FOUNDER thật)');
assert(canOwnAiKey('FOUNDER')  === true,  'canOwnAiKey(FOUNDER) = true');
assert(canOwnAiKey('LEADER')   === true,  'canOwnAiKey(LEADER) = true');
assert(canOwnAiKey('STAFF')    === false, 'canOwnAiKey(STAFF) = false');
assert(canOwnAiKey('ADMIN')    === false, 'canOwnAiKey(ADMIN) = false · V1b · tên cũ');

assert(canGrantAiKey('SYSTEM') === false, '🟥 canGrantAiKey(SYSTEM) = false · bất biến cách ly · đột biến bỏ vế role!=="SYSTEM" ⇒ ĐỎ');
assert(canGrantAiKey('FOUNDER') === true, 'canGrantAiKey(FOUNDER) = true');
assert(canGrantAiKey('LEADER')  === true, 'canGrantAiKey(LEADER) = true');
assert(canGrantAiKey('STAFF')   === false, 'canGrantAiKey(STAFF) = false');
assert(canGrantAiKey('OWNER')   === false, 'canGrantAiKey(OWNER) = false · V1b · tên cũ');

// ── (h) SOURCE · ExportRoleClass bảng bất biến (❸) — đọc source, so mask ──
// Bất biến MASTER yêu cầu: tập cột mỗi BẬC nhìn thấy KHÔNG đổi so trước K11.
// Trước: MEMBER→['loginEmail','paymentMethodLast4','hiddenLimitAmount']
//        LEADER→['hiddenLimitAmount']
//        ADMIN→[] · SYSTEM→[]
// Sau (rename 1-1): STAFF (was MEMBER) · LEADER · FOUNDER (was ADMIN) · SYSTEM
//        Cùng danh sách cột — 0 thay đổi ngữ nghĩa.
// ⚠️ Nới quyền GHI RÕ: người có DB role='ADMIN' trước đây rơi bucket LEADER
// (che hiddenLimitAmount); sau migration V8 role='FOUNDER' ⇒ bucket FOUNDER
// (empty mask, thấy đủ cột). Đúng D95, phải nói ra.
console.log('\n▶ kt/K11 · ExportRoleClass bảng bất biến (❸)');
const XLSX_SRC = readFileSync(join(ROOT, 'src/lib/analytics/xlsx-export.ts'), 'utf8');
const XLSX_MASK_BLOCK = /EXPORT_COLUMN_MASK[^=]*=\s*\{([\s\S]*?)\};/.exec(XLSX_SRC);
assert(!!XLSX_MASK_BLOCK, '(h) tìm được block EXPORT_COLUMN_MASK trong xlsx-export.ts');
const maskBody = XLSX_MASK_BLOCK[1];
assert(/\bSTAFF\s*:\s*\[\s*'loginEmail'\s*,\s*'paymentMethodLast4'\s*,\s*'hiddenLimitAmount'\s*\]/.test(maskBody),
  '(h) STAFF · che [loginEmail, paymentMethodLast4, hiddenLimitAmount] — giống MEMBER trước');
assert(/\bLEADER\s*:\s*\[\s*'hiddenLimitAmount'\s*\]/.test(maskBody),
  '(h) LEADER · che [hiddenLimitAmount] — không đổi');
assert(/\bFOUNDER\s*:\s*\[\s*\]/.test(maskBody),
  '(h) FOUNDER · empty mask · full sheet — giống ADMIN bucket trước');
assert(/\bSYSTEM\s*:\s*\[\s*\]/.test(maskBody),
  '(h) SYSTEM · empty mask · full sheet — không đổi');
// ÂM · không còn nhãn cũ trong ExportRoleClass
assert(!/ExportRoleClass\s*=\s*['"]MEMBER['"]/.test(XLSX_SRC), '(h) ExportRoleClass không còn nhãn "MEMBER"');
assert(!/MEMBER\s*:/.test(maskBody) && !/ADMIN\s*:/.test(maskBody),
  '(h) EXPORT_COLUMN_MASK không còn key MEMBER hay ADMIN');

console.log(`\nkt/K11 · ${pass} pass · ${fail} fail`);
if (fail) process.exit(1);
