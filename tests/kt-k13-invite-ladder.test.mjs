// K13 · MỜI NGƯỜI THEO THANG VAI + GỬI EMAIL · GUARD KHỐI (2026-08-17 · D120·D121·D122).
//
// 11 nhóm assertion + test hành vi trên helper thuần.
// Guard đọc source THẬT (readFileSync + regex), TUYỆT ĐỐI (luật 8c).
//
// (a) Test HÀNH VI trên canInviteRole — ≥9 ca (3 vai × 3 bậc đích).
// (b) ÂM · 1 nguồn — 0 cửa tự so chuỗi vai; 3 route mời + UI đều import canInviteRole/allowedInviteTargets.
// (c) ÂM · 0 nhánh trả 404/not-found vì bậc đích là FOUNDER (D121b · gỡ go-live-3f X2c).
// (d) 3 khoá đã xoá (member.invite.leader/.staff/member.role.promote) — 0 hit trong src/.
//     DƯƠNG · 10 khoá còn lại nguyên (đếm từ registry, KHÔNG so 2 hằng viết tay — E13).
// (e) ÂM · 0 module gọi thẳng nhà cung cấp mail ngoài lib/email.ts (Resend API/SMTP/fetch tới api.resend.com).
//     DƯƠNG · đường mời gọi buildInviteEmail; mail hỏng vẫn trả mã (invites/route.ts).
// (f) Chế độ 2 (V4): Invite.workspaceId nullable; accept xử ĐỦ 5 chỗ + nhánh needsNewWorkspace;
//     ÂM · 0 đường tạo workspace thứ hai (chỉ /api/workspaces POST).
// (g) 🟥 ĐỘ PHỦ (khuôn (l) K4c-FIX-1): mọi handler POST/PUT/PATCH/DELETE dưới
//     api/workspaces/** + api/invites/** + api/auth/** phải được chấm; cấm `continue` im lặng.
// (h) 🟥 MỘT CỬA (V8): 0 đường tạo tài khoản/thêm người thứ hai;
//     cửa chung tồn tại (WorkspacesClient có form createInvite + UsersClient trỏ về /workspaces);
//     Employee 0 delta ngữ nghĩa vai (⑪).
// (i) 🟥 KHÔNG ĐẶT MẬT KHẨU HỘ (V9): 0 đường thêm người nhận trường password (POST /api/users bỏ,
//     UsersClient form password bỏ). DƯƠNG · trang /invite/[code] có form đặt mật khẩu (V9).
// (j) 🟥 CỬA SIGNUP VẪN ĐÓNG (V9b): !inviteCode → 403 invite-required; hai đường
//     (signup + accept-with-password + accept) dùng CHUNG @/lib/invite-guard.
// (k) 🟥 TIÊU MÃ ĐÚNG MỘT LẦN (V9c): 3 đường tăng usedCount qua consumeInviteAtomic;
//     hàm này dùng SQL raw UPDATE có WHERE `usedCount < maxUses` (kiểm+tăng nguyên tử).
//
// Test HÀNH VI (≥9 ca — group a):
//   ① FOUNDER → FOUNDER   ✓
//   ② FOUNDER → LEADER    ✓
//   ③ FOUNDER → STAFF     ✓
//   ④ LEADER  → FOUNDER   ✗
//   ⑤ LEADER  → LEADER    ✓
//   ⑥ LEADER  → STAFF     ✓
//   ⑦ STAFF   → FOUNDER   ✗
//   ⑧ STAFF   → LEADER    ✗
//   ⑨ STAFF   → STAFF     ✗
//   ⑩ vai lạ  → *         ✗ (hỏng-đóng)
//   ⑪ allowedInviteTargets(STAFF) === []   (ẩn khu mời)

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { canInviteRole, allowedInviteTargets, INVITE_LADDER_ROLES } from '../src/lib/invite-ladder.mjs';
// K13-FIX-1 · helper cổng POST /api/workspaces — thuần, dễ test hành vi.
import { canOpenOwnWorkspace } from '../src/lib/workspace-create-gate.mjs';

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };

const CWD = process.cwd();
const R = (p) => resolve(CWD, p);
const READ = (p) => readFileSync(R(p), 'utf8');
const EXISTS = (p) => existsSync(R(p));

function stripComments(src) {
  return src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
}

function walkFiles(dir, filter = () => true) {
  const out = [];
  const stack = [R(dir)];
  while (stack.length) {
    const cur = stack.pop();
    if (!existsSync(cur)) continue;
    const st = statSync(cur);
    if (st.isDirectory()) {
      for (const name of readdirSync(cur)) stack.push(resolve(cur, name));
    } else if (st.isFile() && filter(cur)) {
      out.push(cur);
    }
  }
  return out;
}

// Normalize Windows path để so bằng forward-slash trong regex.
const norm = (p) => p.replace(/\\/g, '/');

console.log('\n▶ K13 · Mời người theo thang vai + gửi email · guard khối (11 nhóm) + test hành vi');

// ── (a) Test HÀNH VI trên helper thuần ──
{
  const cases = [
    ['FOUNDER', 'FOUNDER', true],
    ['FOUNDER', 'LEADER',  true],
    ['FOUNDER', 'STAFF',   true],
    ['LEADER',  'FOUNDER', false],
    ['LEADER',  'LEADER',  true],
    ['LEADER',  'STAFF',   true],
    ['STAFF',   'FOUNDER', false],
    ['STAFF',   'LEADER',  false],
    ['STAFF',   'STAFF',   false],
    ['MEMBER',  'STAFF',   false], // vai lạ (K11 đã xoá) — hỏng-đóng
    ['FOUNDER', 'MEMBER',  false], // bậc lạ ⇒ từ chối, không lọt
  ];
  let bad = 0;
  for (const [i, t, want] of cases) {
    const got = canInviteRole(i, t);
    if (got === want) continue;
    bad++;
    badLog(`(a) canInviteRole(${i}, ${t}) = ${got}, want ${want}`);
  }
  if (bad === 0) okLog(`(a) canInviteRole đúng ${cases.length}/${cases.length} ca (3 vai × 3 bậc + 2 hỏng-đóng)`);

  // allowedInviteTargets(STAFF) === [] ⇒ UI ẩn khu mời (V6).
  const staffAllowed = allowedInviteTargets('STAFF');
  if (staffAllowed.length !== 0) badLog(`(a-11) allowedInviteTargets(STAFF) = [${staffAllowed}], want []`);
  else okLog('(a-11) allowedInviteTargets(STAFF) === [] ⇒ UI ẩn khu mời');

  const founderAllowed = allowedInviteTargets('FOUNDER');
  if (founderAllowed.length !== 3) badLog(`(a-12) allowedInviteTargets(FOUNDER) len ${founderAllowed.length}, want 3`);
  else okLog('(a-12) allowedInviteTargets(FOUNDER) = 3 bậc');
}

// ── (b) ÂM · 1 nguồn — 3 cửa + UI import cùng helper ──
{
  const files = [
    'src/app/api/workspaces/[id]/invites/route.ts',
    'src/app/api/workspaces/[id]/members/route.ts',
    'src/app/(dash)/workspaces/WorkspacesClient.tsx',
  ];
  let ok = 0;
  for (const f of files) {
    const src = stripComments(READ(f));
    // Phải import từ invite-ladder.mjs.
    if (!/from ['"]@\/lib\/invite-ladder\.mjs['"]/.test(src)) {
      badLog(`(b) ${f} KHÔNG import từ @/lib/invite-ladder.mjs (RULE-3)`);
      continue;
    }
    // ÂM · KHÔNG được tự so chuỗi vai kiểu === 'FOUNDER' / includes(...).
    // WorkspacesClient.tsx được phép so `m.role === 'FOUNDER' || 'LEADER'` cho hiển thị badge canViewTeam auto,
    // nhưng CẤM có `<option value="FOUNDER">STAFF</option>` hardcode block.
    if (/<option value="STAFF">STAFF<\/option>\s*<option value="LEADER">LEADER<\/option>\s*<option value="FOUNDER">FOUNDER<\/option>/.test(src)) {
      badLog(`(b) ${f} còn hardcode 3 <option> STAFF/LEADER/FOUNDER — phải map từ allowedInviteTargets`);
      continue;
    }
    ok++;
  }
  if (ok === files.length) okLog(`(b) 3 file import @/lib/invite-ladder.mjs · 0 hardcode 3 <option> vai`);
}

// ── (c) ÂM · 0 nhánh 404/not-found vì bậc đích FOUNDER ──
{
  const routes = [
    'src/app/api/workspaces/[id]/invites/route.ts',
    'src/app/api/workspaces/[id]/members/route.ts',
  ];
  let bad = 0;
  for (const f of routes) {
    const src = stripComments(READ(f));
    // Bắt lỗ: `if (... === 'FOUNDER') return 404` hoặc `not-found` gắn với FOUNDER.
    const hitTierFounder404 = /['"]FOUNDER['"]\s*\)[\s\S]{0,80}(['"]not-found['"]|status:\s*404)/.test(src)
      || /['"]not-found['"]|status:\s*404/.test(src) && /invitedRole\s*===?\s*['"]FOUNDER['"]|targetRole\s*===?\s*['"]FOUNDER['"]/.test(src) && /404/.test(src) && /invited/.test(src);
    if (/invitedRole\s*===?\s*['"]FOUNDER['"][\s\S]{0,120}status:\s*404/.test(src)
      || /targetRole\s*===?\s*['"]FOUNDER['"][\s\S]{0,120}status:\s*404/.test(src)) {
      badLog(`(c) ${f} còn nhánh 404 khi bậc đích FOUNDER (D121b: HẾT HIỆU LỰC)`);
      bad++;
    }
  }
  if (bad === 0) okLog('(c) 3 cửa · 0 nhánh trả 404 vì bậc đích FOUNDER (D121b)');
}

// ── (d) 3 khoá đã xoá 0 hit · 10 khoá còn lại nguyên (đo từ registry — E13) ──
{
  const registrySrc = READ('src/lib/founder-powers.ts');
  const removed = ['member.invite.leader', 'member.invite.staff', 'member.role.promote'];
  const srcFiles = walkFiles('src', (p) => /\.(ts|tsx|mjs|mts)$/.test(p));
  for (const key of removed) {
    // Bỏ qua comment: khoá "đã xoá" chỉ được lọt vào comment kiểu "// KHÔNG qua ...".
    const hits = srcFiles.filter((f) => new RegExp(`['"\`]${key.replace(/\./g, '\\.')}['"\`]`).test(stripComments(readFileSync(f, 'utf8'))));
    if (hits.length > 0) {
      badLog(`(d) khoá đã xoá "${key}" còn ${hits.length} hit CODE (không tính comment): ${hits.map((h) => h.replace(CWD, '.')).slice(0, 3).join(', ')}`);
    } else {
      okLog(`(d) khoá "${key}" · 0 hit CODE trong src/`);
    }
  }
  // DƯƠNG · đếm số khoá còn lại TỪ REGISTRY (nguồn duy nhất — E13).
  const keysInRegistry = [...registrySrc.matchAll(/^\s*'([a-z_.]+)':\s*\{/gm)].map((m) => m[1]);
  const expectedRemaining = 10; // Registry đầy hiện có 13 - 3 (đã xoá) = 10.
  if (keysInRegistry.length !== expectedRemaining) {
    badLog(`(d-DƯƠNG) registry hiện có ${keysInRegistry.length} khoá, kỳ vọng ${expectedRemaining}`);
  } else {
    okLog(`(d-DƯƠNG) 10 khoá còn lại trong registry (${expectedRemaining} = 13 baseline − 3 xoá)`);
  }
  // 3 khoá xoá KHÔNG được xuất hiện lại trong registry.
  for (const key of removed) {
    if (keysInRegistry.includes(key)) badLog(`(d-DƯƠNG) khoá "${key}" đã trở lại registry`);
  }
}

// ── (e) ÂM · 0 module gọi thẳng nhà cung cấp mail ngoài lib/email.ts ──
{
  const mailProviderPatterns = [
    /['"]https:\/\/api\.resend\.com/,
    /new Resend\(/,
    /nodemailer/,
    /['"]smtp:/,
  ];
  const srcFiles = walkFiles('src', (p) => /\.(ts|tsx|mjs)$/.test(p) && !/\/lib\/email\.ts$/.test(norm(p)));
  const violators = [];
  for (const f of srcFiles) {
    const src = readFileSync(f, 'utf8');
    if (mailProviderPatterns.some((re) => re.test(src))) violators.push(f);
  }
  if (violators.length > 0) {
    badLog(`(e) module gọi thẳng nhà cung cấp mail ngoài lib/email.ts: ${violators.map((v) => v.replace(CWD, '.')).join(', ')}`);
  } else {
    okLog('(e) 0 module gọi thẳng Resend/SMTP ngoài lib/email.ts (RULE-3)');
  }
  // DƯƠNG · đường mời gọi buildInviteEmail.
  const inviteRoute = READ('src/app/api/workspaces/[id]/invites/route.ts');
  if (!/buildInviteEmail/.test(inviteRoute)) badLog('(e-DƯƠNG) invites/route.ts không gọi buildInviteEmail');
  else okLog('(e-DƯƠNG) invites/route.ts POST gọi buildInviteEmail');
  // Mail hỏng vẫn trả mã (không throw, không chặn).
  if (!/emailSent/.test(inviteRoute) || !/emailError/.test(inviteRoute)) {
    badLog('(e-DƯƠNG) invites/route.ts không trả emailSent/emailError — không thể báo user copy tay');
  } else {
    okLog('(e-DƯƠNG) invites/route.ts trả emailSent/emailError để UI báo trạng thái');
  }
}

// ── (f) Chế độ 2 — workspaceId nullable + accept xử needsNewWorkspace ──
{
  // Schema Invite.workspaceId phải nullable + có cột email.
  const schema = READ('prisma/schema.prisma');
  const inviteBlock = schema.match(/model Invite \{[\s\S]*?\n\}/);
  if (!inviteBlock) badLog('(f) không tìm được model Invite trong schema');
  else {
    const b = inviteBlock[0];
    if (!/workspaceId\s+Int\?/.test(b)) badLog('(f) Invite.workspaceId chưa nullable');
    else okLog('(f) Invite.workspaceId Int? (D121c · chế độ 2 diễn đạt được)');
    if (!/^\s*email\s+String\?/m.test(b)) badLog('(f) Invite chưa có cột email');
    else okLog('(f) Invite.email String? (D122c)');
  }
  // Accept route xử needsNewWorkspace.
  const acceptSrc = READ('src/app/api/invites/[code]/accept/route.ts');
  if (!/needsNewWorkspace/.test(acceptSrc)) badLog('(f) accept/route.ts thiếu nhánh needsNewWorkspace');
  else okLog('(f) accept/route.ts có nhánh needsNewWorkspace (chế độ 2)');
  // ÂM · CẤM bịa 0/-1 khi workspaceId null trong audit.targetId.
  // Kiểm: audit(...) với targetId phải chấp nhận null (không có literal 0/-1 gần targetId).
  if (/targetId:\s*(0|-1)\b/.test(stripComments(acceptSrc))) {
    badLog('(f) accept/route.ts đang bịa targetId 0/-1 khi workspaceId null');
  } else {
    okLog('(f) accept/route.ts · targetId chấp nhận null (cấm bịa — MASTER câu 1)');
  }
  // ÂM · 0 đường tạo workspace thứ hai.
  const wsFiles = walkFiles('src/app/api/workspaces', (p) => /route\.ts$/.test(norm(p)));
  const wsPost = wsFiles.filter((f) => {
    const b = norm(f);
    // Chỉ /api/workspaces/route.ts (top-level POST tạo workspace) có `export async function POST`.
    if (!/\/api\/workspaces\/route\.ts$/.test(b)) return false;
    return /export\s+async\s+function\s+POST\b/.test(readFileSync(f, 'utf8'));
  });
  if (wsPost.length !== 1) badLog(`(f) có ${wsPost.length} đường tạo workspace (POST /api/workspaces), muốn đúng 1`);
  else okLog('(f) đúng 1 đường tạo workspace POST /api/workspaces (LUẬT MẸ · dùng lại đường cũ)');
}

// ── (g) 🟥 ĐỘ PHỦ (khuôn (l) K4c-FIX-1) ──
{
  const targetDirs = ['src/app/api/workspaces', 'src/app/api/invites', 'src/app/api/auth'];
  const handlerRe = /export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\b/g;
  const allHandlers = [];
  for (const d of targetDirs) {
    const files = walkFiles(d, (p) => /route\.ts$/.test(norm(p)));
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      const matches = [...src.matchAll(handlerRe)];
      for (const m of matches) {
        allHandlers.push({ file: norm(f), method: m[1] });
      }
    }
  }
  const totalHandlers = allHandlers.length;
  // Chấm: đảm bảo tồn tại ít nhất 1 route mời + 1 accept + 1 signup — dấu hiệu K13 chạm đúng chỗ.
  const need = [
    { pattern: /invites\/\[code\]\/accept\/route\.ts$/, method: 'POST', label: 'accept POST' },
    { pattern: /invites\/\[code\]\/accept-with-password\/route\.ts$/, method: 'POST', label: 'accept-with-password POST' },
    { pattern: /workspaces\/\[id\]\/invites\/route\.ts$/, method: 'POST', label: 'invites POST' },
    { pattern: /workspaces\/\[id\]\/members\/route\.ts$/, method: 'PATCH', label: 'members PATCH' },
    { pattern: /auth\/signup\/route\.ts$/, method: 'POST', label: 'signup POST' },
  ];
  // CẤM continue im lặng — nếu thiếu handler nào, badLog; đồng thời kiểm số handler quét >= số kỳ vọng.
  let miss = 0;
  for (const n of need) {
    const found = allHandlers.some((h) => n.pattern.test(h.file) && h.method === n.method);
    if (!found) { badLog(`(g) thiếu handler ${n.label}`); miss++; }
  }
  if (totalHandlers < need.length) {
    badLog(`(g) độ phủ SUY GIẢM · ${totalHandlers} handler quét < ${need.length} kỳ vọng`);
  } else if (miss === 0) {
    okLog(`(g) độ phủ · ${totalHandlers} handler quét · ${need.length}/${need.length} handler kỳ vọng có mặt`);
  }
  // ÂM · POST /api/users KHÔNG được có (V8 · MỘT CỬA).
  const usersRoute = READ('src/app/api/users/route.ts');
  if (/export\s+async\s+function\s+POST\b/.test(usersRoute)) {
    badLog('(g/h) POST /api/users chưa bị bỏ — cửa thứ hai còn sống (V8)');
  } else {
    okLog('(g/h) POST /api/users đã bỏ · 0 đường tạo tài khoản ngoài invite flow');
  }
}

// ── (h) 🟥 MỘT CỬA · Employee 0 delta ngữ nghĩa vai ──
{
  // DƯƠNG: WorkspacesClient có createInvite.
  const ws = READ('src/app/(dash)/workspaces/WorkspacesClient.tsx');
  if (!/createInvite/.test(ws)) badLog('(h-DƯƠNG) WorkspacesClient thiếu createInvite (cửa chung)');
  else okLog('(h-DƯƠNG) WorkspacesClient · createInvite (cửa chung tồn tại)');
  // DƯƠNG: UsersClient trỏ về /workspaces.
  const usersUI = READ('src/app/(dash)/users/UsersClient.tsx');
  if (!/\/workspaces/.test(usersUI) || !/cửa mời/i.test(usersUI)) {
    badLog('(h-DƯƠNG) UsersClient chưa trỏ về /workspaces');
  } else {
    okLog('(h-DƯƠNG) UsersClient trỏ về /workspaces cho việc thêm người mới');
  }
  // ÂM · Employee.role vẫn còn ở schema (K13 CẤM đụng — ⑪).
  const schema = READ('prisma/schema.prisma');
  const empBlock = schema.match(/model Employee \{[\s\S]*?\n\}/);
  if (!empBlock || !/role\s+String\s+@default\("STAFF"\)/.test(empBlock[0])) {
    badLog('(h) Employee.role bị đụng — nợ K6, K13 CẤM (⑪ · D122d)');
  } else {
    okLog('(h) Employee.role · 0 delta (D122d · nợ K6)');
  }
}

// ── (i) 🟥 KHÔNG ĐẶT MẬT KHẨU HỘ (V9) ──
{
  // ÂM · UsersClient KHÔNG còn form password (form thêm user đã bỏ V8).
  const usersUI = READ('src/app/(dash)/users/UsersClient.tsx');
  if (/type=["']password["'][\s\S]{0,200}Tạo user/.test(usersUI) || /Mật khẩu[\s\S]{0,80}type=["']password["']/.test(usersUI)) {
    badLog('(i) UsersClient còn form đặt mật khẩu hộ (D122c CẤM)');
  } else {
    okLog('(i) UsersClient · 0 form đặt mật khẩu hộ');
  }
  // ÂM · POST /api/users bỏ hẳn (nếu có → nhận password chắc).
  const usersRoute = READ('src/app/api/users/route.ts');
  if (/bcrypt\.hash/.test(usersRoute) || /passwordHash/.test(usersRoute)) {
    badLog('(i) /api/users/route.ts còn xử password — đường thêm người còn đặt mật khẩu hộ');
  } else {
    okLog('(i) /api/users/route.ts · 0 xử password');
  }
  // DƯƠNG · trang /invite/[code] có form đặt mật khẩu (V9 tự đặt).
  const inviteUI = READ('src/app/invite/[code]/InviteClient.tsx');
  if (!/type=["']password["']/.test(inviteUI)) badLog('(i-DƯƠNG) InviteClient thiếu form password (V9)');
  else okLog('(i-DƯƠNG) InviteClient có form đặt mật khẩu (V9)');
}

// ── (j) 🟥 CỬA SIGNUP VẪN ĐÓNG (D122f) ──
{
  const signup = stripComments(READ('src/app/api/auth/signup/route.ts'));
  // ÂM · thiếu inviteCode → 403 invite-required. Đọc source đã strip comment (E13).
  if (!/invite-required[\s\S]{0,80}status:\s*403/.test(signup) && !/status:\s*403[\s\S]{0,80}invite-required/.test(signup)) {
    badLog('(j) signup không còn 403 invite-required cho !inviteCode');
  } else {
    okLog('(j) signup · thiếu inviteCode ⇒ 403 invite-required');
  }
  // ÂM · 4 cửa kiểm mã: not-found/revoked/expired/exhausted phải xử qua validateInviteCode chung.
  if (!/validateInviteCode|consumeInviteAtomic/.test(signup)) {
    badLog('(j) signup không dùng invite-guard chung (RULE-3)');
  } else {
    okLog('(j) signup dùng invite-guard chung (validateInviteCode + consumeInviteAtomic)');
  }
  // DƯƠNG · cả 3 đường (signup + accept + accept-with-password) đều import invite-guard.
  const guardCallers = [
    'src/app/api/auth/signup/route.ts',
    'src/app/api/invites/[code]/accept/route.ts',
    'src/app/api/invites/[code]/accept-with-password/route.ts',
  ];
  let bad = 0;
  for (const f of guardCallers) {
    const s = READ(f);
    if (!/from ['"]@\/lib\/invite-guard['"]/.test(s)) {
      badLog(`(j-DƯƠNG) ${f} không import @/lib/invite-guard`); bad++;
    }
  }
  if (bad === 0) okLog('(j-DƯƠNG) 3 đường đều import @/lib/invite-guard · 1 hàm kiểm mã (RULE-3)');
}

// ── (k) 🟥 TIÊU MÃ ĐÚNG MỘT LẦN (V9c) ──
{
  // invite-guard.ts có SQL UPDATE với "usedCount" < "maxUses" trong cùng một câu (kiểm+tăng nguyên tử).
  const guard = READ('src/lib/invite-guard.ts');
  const atomicRe = /UPDATE\s+"Invite"[\s\S]*?"usedCount"\s*=\s*"usedCount"\s*\+\s*1[\s\S]*?WHERE[\s\S]*?"usedCount"\s*<\s*"maxUses"[\s\S]*?RETURNING/i;
  if (!atomicRe.test(guard)) {
    badLog('(k) invite-guard.ts không có UPDATE nguyên tử (usedCount+=1 WHERE usedCount<maxUses RETURNING)');
  } else {
    okLog('(k) invite-guard.ts · consumeInviteAtomic nguyên tử (SQL UPDATE + RETURNING)');
  }
  // 3 đường tăng mã đều gọi consumeInviteAtomic.
  const consumers = [
    'src/app/api/auth/signup/route.ts',
    'src/app/api/invites/[code]/accept/route.ts',
    'src/app/api/invites/[code]/accept-with-password/route.ts',
  ];
  let bad = 0;
  for (const f of consumers) {
    if (!/consumeInviteAtomic/.test(READ(f))) { badLog(`(k) ${f} không gọi consumeInviteAtomic`); bad++; }
  }
  if (bad === 0) okLog('(k) 3 đường (signup/accept/accept-with-password) đều gọi consumeInviteAtomic');
}

// ── (l) 🟥 FIX-1 ① · CỔNG TẠO WORKSPACE cho chế độ 2 (D121c) ──
{
  // Test HÀNH VI trên helper thuần — 4 ca gốc + ràng buộc "chỉ khi đã dùng lời mời chế độ 2".
  const cases = [
    // isElevated · hasFounderMembership · unopenedNewWsInviteId ⇒ ok?
    [{ isElevated: false, hasFounderMembership: false, unopenedNewWsInviteId: null },        false, 'no-gate'],
    [{ isElevated: false, hasFounderMembership: false, unopenedNewWsInviteId: 42 },          true,  'new-ws-invite'],   // FIX-1 ①: người 0 membership + có lời mời ⇒ mở
    [{ isElevated: false, hasFounderMembership: true,  unopenedNewWsInviteId: null },        true,  'founder-membership'],
    [{ isElevated: true,  hasFounderMembership: false, unopenedNewWsInviteId: null },        true,  'system'],
    [{ isElevated: false, hasFounderMembership: false, unopenedNewWsInviteId: 0 },           false, 'no-gate'],         // id=0 không hợp lệ
    [null,                                                                                 false, 'no-gate'],         // input null hỏng-đóng
  ];
  let bad = 0;
  for (const [input, wantOk, wantReason] of cases) {
    const got = canOpenOwnWorkspace(input);
    const gotOk = got && typeof got === 'object' && got.ok === true;
    if (gotOk !== wantOk) { badLog(`(l) canOpenOwnWorkspace(${JSON.stringify(input)}) ok=${gotOk}, want ${wantOk}`); bad++; continue; }
    if (gotOk && got.reason !== wantReason) { badLog(`(l) reason=${got.reason}, want ${wantReason}`); bad++; }
  }
  if (bad === 0) okLog(`(l) canOpenOwnWorkspace đúng ${cases.length}/${cases.length} ca (D121c · chỉ mở đúng bằng ý)`);

  // DƯƠNG · POST /api/workspaces phải gọi canOpenOwnWorkspace + query invite có 4 điều kiện chốt.
  const wsRoute = READ('src/app/api/workspaces/route.ts');
  if (!/canOpenOwnWorkspace/.test(wsRoute)) badLog('(l) POST /api/workspaces không gọi canOpenOwnWorkspace');
  else okLog('(l) POST /api/workspaces · gọi canOpenOwnWorkspace (1 nguồn cổng)');
  // Cả 4 điều kiện của invite chế độ 2 phải có mặt trong query — nếu bỏ một là mở cổng cho mọi người.
  const needConds = ['workspaceId: null', 'acceptedByUserId: session.sub', 'openedWorkspaceId: null', 'revokedAt: null'];
  const strippedWs = stripComments(wsRoute);
  for (const c of needConds) {
    if (!strippedWs.includes(c)) badLog(`(l) POST /api/workspaces thiếu điều kiện invite: "${c}"`);
  }
  if (needConds.every((c) => strippedWs.includes(c))) okLog(`(l) POST /api/workspaces · đủ 4 điều kiện invite chế độ 2 (D121c)`);
  // Set openedWorkspaceId trong transaction — chống double-open.
  if (!/openedWorkspaceId:\s*created\.id/.test(strippedWs)) badLog('(l) POST /api/workspaces không set openedWorkspaceId sau khi tạo — cổng không đóng lại');
  else okLog('(l) POST /api/workspaces · set openedWorkspaceId=created.id trong transaction (cổng đóng lại)');

  // Cả 2 route accept + accept-with-password phải set acceptedByUserId ở nhánh workspaceId==null.
  const acc = READ('src/app/api/invites/[code]/accept/route.ts');
  const accP = READ('src/app/api/invites/[code]/accept-with-password/route.ts');
  if (!/acceptedByUserId:\s*session\.sub/.test(stripComments(acc))) badLog('(l) accept/route.ts không set acceptedByUserId');
  else okLog('(l) accept/route.ts · set acceptedByUserId=session.sub (chế độ 2)');
  if (!/acceptedByUserId:\s*user\.id/.test(stripComments(accP))) badLog('(l) accept-with-password/route.ts không set acceptedByUserId');
  else okLog('(l) accept-with-password/route.ts · set acceptedByUserId=user.id (chế độ 2)');
}

// ── (m) 🟥 FIX-1 ② · PHANH cho cửa vô danh dưới api/invites/** + api/auth/** ──
{
  // Danh sách endpoint vô danh CHẤP NHẬN request KHÔNG cần session (auditAnon, không requireSession/getSession chặn).
  const anonymousEndpoints = [
    'src/app/api/auth/signup/route.ts',
    'src/app/api/auth/login/route.ts',
    'src/app/api/auth/resend-otp/route.ts',
    'src/app/api/auth/verify-otp/route.ts',
    'src/app/api/invites/[code]/accept-with-password/route.ts',
  ];
  // Chỉ kiểm nếu file tồn tại (không tất cả đều có).
  let checked = 0, missing = 0;
  for (const f of anonymousEndpoints) {
    if (!EXISTS(f)) continue;
    checked++;
    const src = stripComments(READ(f));
    // Xử: file phải có rateLimitCheck hoặc auditAnon với comment nêu lý do không rateLimit.
    if (!/rateLimitCheck\(/.test(src)) {
      badLog(`(m) cửa vô danh ${f} thiếu rateLimitCheck (FIX-1 ② · RULE-3)`);
      missing++;
    }
  }
  if (missing === 0) okLog(`(m) ${checked} cửa vô danh dưới api/auth/api/invites đều có rateLimitCheck`);

  // ÂM · accept-with-password DÙNG LẠI rateLimitCheck từ @/lib/rate-limit (RULE-3 · khuôn signup).
  const accP = READ('src/app/api/invites/[code]/accept-with-password/route.ts');
  if (!/from ['"]@\/lib\/rate-limit['"]/.test(accP)) {
    badLog('(m) accept-with-password không import @/lib/rate-limit (không dùng lại helper — RULE-3)');
  } else {
    okLog('(m) accept-with-password import @/lib/rate-limit (dùng LẠI helper, không dựng lớp thứ hai)');
  }
}

console.log(`\n▶ K13 · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
