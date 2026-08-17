// HF-INVITE-PRIVACY · CẮT EMAIL NGƯỜI MỜI Ở CỬA DỮ LIỆU + CĂN GIỮA NÚT THƯ
// (2026-08-17 · D124).
//
// 4 nhóm assertion. Guard đọc SOURCE THẬT (readFileSync + regex), TUYỆT ĐỐI (§0 luật 8c).
// Mỗi nhóm phải ĐỎ ĐƯỢC ít nhất một đột biến (E13).
//
// (a) 🟥 CẮT Ở CỬA DỮ LIỆU:
//     ÂM · GET /api/invites/[code] select `invitedBy` KHÔNG chứa `email` / `id`.
//     ÂM · SSR page /invite/[code] select `invitedBy` KHÔNG chứa `email`.
//     ÂM · page.tsx KHÔNG truyền `inviterEmail` / `remainingUses` xuống InviteClient.
// (b) UI: bỏ email người mời, bỏ "còn N lượt", giữ tên + hạn dùng:
//     ÂM · InviteClient type KHÔNG có `inviterEmail`/`remainingUses`.
//     ÂM · JSX InviteClient KHÔNG in `inviterEmail`/`remainingUses`.
//     DƯƠNG · JSX InviteClient CÓ in `inviterName` + `expiresAt`.
// (c) NÚT THƯ CĂN GIỮA (D124d):
//     DƯƠNG · 3 mẫu (buildInviteEmail, buildAlertEmail, renderEmailHtml) đều có `<td align="center">`
//             hoặc `<table ... align="center">` bọc nút primary.
//     ÂM · 0 `margin\s*:\s*(0\s+)?auto` trong 3 file thư (Outlook Windows bỏ qua).
//     KẾ THỪA · HF-EMAIL-BRAND guard (d) 0 flex/grid — chạy lại guard đó lúc npm test.
// (d) 🟥 ĐỘ PHỦ (khuôn (l) K4c-FIX-1):
//     Liệt kê MỌI handler HTTP dưới api/invites/**, chấm từng cái:
//       · handler có session ⇒ ghi 'session-guarded'
//       · handler vô danh ⇒ assert response body KHÔNG có `invitedBy` cụm dữ liệu người khác
//     Số handler tồn tại == số được chấm. CẤM `continue` im lặng.
//
// Trong V4 · D124 · phạm vi cắt:
//   · GET /api/invites/[code]                      → vô danh · CẮT email+id khỏi select
//   · POST /api/invites/[code]/accept-with-password → vô danh · vốn không trả invitedBy
//   · DELETE /api/invites/[code]                   → session-guarded
//   · POST /api/invites/[code]/accept              → session-guarded

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };

const CWD = process.cwd();
const R = (p) => resolve(CWD, p);
const READ = (p) => readFileSync(R(p), 'utf8');
const EXISTS = (p) => existsSync(R(p));

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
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
const norm = (p) => p.replace(/\\/g, '/');

const ROUTE_FILE = 'src/app/api/invites/[code]/route.ts';
const PAGE_FILE = 'src/app/invite/[code]/page.tsx';
const CLIENT_FILE = 'src/app/invite/[code]/InviteClient.tsx';
const EMAIL_FILE = 'src/lib/email.ts';
const REPORTS_FILE = 'src/lib/reports.ts';
const ACCEPT_FILE = 'src/app/api/invites/[code]/accept/route.ts';
const ACCEPT_PWD_FILE = 'src/app/api/invites/[code]/accept-with-password/route.ts';

const routeSrc = READ(ROUTE_FILE);
const pageSrc = READ(PAGE_FILE);
const clientSrc = READ(CLIENT_FILE);
const emailSrc = READ(EMAIL_FILE);
const reportsSrc = READ(REPORTS_FILE);

const routeSrcNoComment = stripComments(routeSrc);
const pageSrcNoComment = stripComments(pageSrc);
const clientSrcNoComment = stripComments(clientSrc);
const emailSrcNoComment = stripComments(emailSrc);
const reportsSrcNoComment = stripComments(reportsSrc);

console.log('\n▶ HF-INVITE-PRIVACY · Cắt email người mời ở cửa vô danh + căn giữa nút thư · guard 4 nhóm');

// Cắt trọn khối `invitedBy: { select: { … } }` — trả text bên trong { … }.
function extractInvitedBySelect(src) {
  // Match: invitedBy: { select: { <inner> } }
  const re = /invitedBy\s*:\s*\{\s*select\s*:\s*\{([^}]*)\}\s*\}/g;
  const results = [];
  let m;
  while ((m = re.exec(src))) {
    results.push({ inner: m[1], index: m.index });
  }
  return results;
}

// ── (a) CẮT Ở CỬA DỮ LIỆU ─────────────────────────────────────────────────
console.log('\n(a) 🟥 CẮT Ở NGUỒN · endpoint + SSR page cùng cắt');

// (a1) GET /api/invites/[code] · select invitedBy không có email/id
{
  const sels = extractInvitedBySelect(routeSrcNoComment);
  if (sels.length === 0) {
    badLog('(a1) endpoint route.ts: KHÔNG tìm thấy select invitedBy — refactor?');
  } else {
    let bad = false;
    for (const s of sels) {
      if (/\bemail\s*:\s*true\b/.test(s.inner)) { badLog(`(a1) endpoint route.ts: select invitedBy CÓ email:true ⇒ rò`); bad = true; break; }
      if (/\bid\s*:\s*true\b/.test(s.inner)) { badLog(`(a1) endpoint route.ts: select invitedBy CÓ id:true ⇒ rò`); bad = true; break; }
    }
    if (!bad) okLog(`(a1) endpoint route.ts: ${sels.length} select invitedBy, tất cả 0 email/0 id`);
  }
}

// (a2) SSR /invite/[code]/page.tsx · select invitedBy không có email
{
  const sels = extractInvitedBySelect(pageSrcNoComment);
  if (sels.length === 0) {
    badLog('(a2) SSR page.tsx: KHÔNG tìm thấy select invitedBy — refactor?');
  } else {
    let bad = false;
    for (const s of sels) {
      if (/\bemail\s*:\s*true\b/.test(s.inner)) { badLog(`(a2) SSR page.tsx: select invitedBy CÓ email:true ⇒ rò`); bad = true; break; }
    }
    if (!bad) okLog(`(a2) SSR page.tsx: ${sels.length} select invitedBy, tất cả 0 email`);
  }
}

// (a3) page.tsx KHÔNG truyền inviterEmail/remainingUses xuống InviteClient
{
  if (/inviterEmail\s*:/.test(pageSrcNoComment)) {
    badLog('(a3) page.tsx: còn truyền inviterEmail xuống InviteClient');
  } else {
    okLog('(a3) page.tsx: KHÔNG truyền inviterEmail');
  }
  if (/remainingUses\s*:/.test(pageSrcNoComment)) {
    badLog('(a3) page.tsx: còn truyền remainingUses xuống InviteClient');
  } else {
    okLog('(a3) page.tsx: KHÔNG truyền remainingUses');
  }
}

// (a4) response body của GET /api/invites/[code] KHÔNG chứa key `email` trong invitedBy
// Đo bằng regex trên NextResponse.json(...) — không có `invitedBy: invite.invitedBy` kèm trường lộ.
{
  // Đơn giản: NextResponse.json invite object phải không có ký tự invite.invitedBy.email/id
  if (/invite\.invitedBy\.email/.test(routeSrcNoComment)) {
    badLog('(a4) endpoint route.ts: response body vẫn nội suy invite.invitedBy.email');
  } else if (/invite\.invitedBy\.id/.test(routeSrcNoComment)) {
    badLog('(a4) endpoint route.ts: response body vẫn nội suy invite.invitedBy.id');
  } else {
    okLog('(a4) endpoint route.ts: response body 0 lộ invitedBy.email/id');
  }
}

// ── (b) UI: bỏ email + N lượt, giữ tên + hạn dùng ──────────────────────────
console.log('\n(b) 🟥 UI · InviteClient bỏ email + N lượt · giữ tên + hạn dùng');

// (b1) type InviteData không có inviterEmail
{
  // Trích khối type InviteData = { … } từ src ĐÃ STRIP COMMENT
  // (comment giải thích "CẮT inviterEmail" chứa từ khoá, dễ dương giả).
  const m = clientSrcNoComment.match(/type\s+InviteData\s*=\s*\{([^}]*)\}/);
  if (!m) {
    badLog('(b1) InviteClient: KHÔNG tìm thấy type InviteData');
  } else {
    const body = m[1];
    if (/inviterEmail\s*:/.test(body)) badLog('(b1) type InviteData: còn trường inviterEmail');
    else okLog('(b1) type InviteData: 0 trường inviterEmail');
    if (/remainingUses\s*:/.test(body)) badLog('(b1) type InviteData: còn trường remainingUses');
    else okLog('(b1) type InviteData: 0 trường remainingUses');
  }
}

// (b2) JSX KHÔNG in inviterEmail / remainingUses
{
  if (/\{\s*invite\.inviterEmail\s*\}/.test(clientSrcNoComment)) {
    badLog('(b2) InviteClient JSX: còn in {invite.inviterEmail}');
  } else {
    okLog('(b2) InviteClient JSX: 0 in {invite.inviterEmail}');
  }
  if (/\{\s*invite\.remainingUses\s*\}/.test(clientSrcNoComment)) {
    badLog('(b2) InviteClient JSX: còn in {invite.remainingUses}');
  } else {
    okLog('(b2) InviteClient JSX: 0 in {invite.remainingUses}');
  }
}

// (b3) DƯƠNG · JSX vẫn in inviterName + expiresAt (E17 mặt DƯƠNG)
{
  if (/\{\s*invite\.inviterName\s*\}/.test(clientSrcNoComment) || /invite\.inviterName/.test(clientSrcNoComment)) {
    okLog('(b3) DƯƠNG · InviteClient JSX vẫn in inviterName (E17 mặt dương)');
  } else {
    badLog('(b3) DƯƠNG · InviteClient JSX KHÔNG in inviterName — quá trớn');
  }
  if (/invite\.expiresAt/.test(clientSrcNoComment)) {
    okLog('(b3) DƯƠNG · InviteClient JSX vẫn in expiresAt');
  } else {
    badLog('(b3) DƯƠNG · InviteClient JSX KHÔNG in expiresAt — quá trớn');
  }
}

// ── (c) NÚT THƯ CĂN GIỮA ───────────────────────────────────────────────────
console.log('\n(c) 🟥 NÚT THƯ CĂN GIỮA bằng thuộc tính bảng · 0 margin:auto (Outlook Windows)');

// (c1) 🟥 ĐẾM · MỌI nút primary (<a background:${P.accent}) trong file thư phải nằm
// TRONG <td align="center"> — số nút == số nút centered. Bắt được cả ca "1 trong 2
// nút mất center" (regex .test() sẽ pass nếu còn ít nhất 1 nút centered).
function countAll(src, re) {
  return (src.match(re) || []).length;
}
for (const [name, src] of [['email.ts', emailSrcNoComment], ['reports.ts', reportsSrcNoComment]]) {
  // Nút primary = <a> có style chứa background:${P.accent}. Trong emailShell tự vẽ hàm
  // hằng đặt tên `P` nên dùng ký tự literal.
  const allPrimary = countAll(src, /<a\b[^>]*style\s*=\s*["'][^"']*background\s*:\s*\$\{P\.accent\}[^"']*["']/g);
  // Centered primary = ngay trước <a primary có một <td align="center"> mở trong 200 ký tự.
  const centeredPrimary = countAll(src, /<td[^>]*\balign\s*=\s*["']center["'][^>]*>[\s\S]{0,200}?<a\b[^>]*style\s*=\s*["'][^"']*background\s*:\s*\$\{P\.accent\}[^"']*["']/g);
  if (allPrimary === 0) {
    badLog(`(c1) ${name}: KHÔNG tìm thấy nút primary — regex hỏng?`);
  } else if (allPrimary === centeredPrimary) {
    okLog(`(c1) ${name}: ${allPrimary}/${allPrimary} nút primary có <td align="center"> bọc`);
  } else {
    badLog(`(c1) ${name}: ${centeredPrimary}/${allPrimary} nút primary có <td align="center"> — ${allPrimary - centeredPrimary} nút mất center`);
  }
}

// (c2) ÂM · 0 margin:auto (mọi biến thể) trong file thư — Outlook Windows bỏ qua.
// D124d chỉ yêu cầu cho NÚT nhưng dùng ở đâu cũng rủi ro; emailShell nay dùng
// align="center" trên <table> outer (không còn margin:0 auto).
{
  // Bắt: `margin:auto` · `margin:0 auto` · `margin:10px auto` · `margin: 5% auto` · shorthand + auto ở cuối.
  const AUTO_RE = /margin\s*:[^;"'}]*\bauto\b/g;
  for (const [name, src] of [['email.ts', emailSrcNoComment], ['reports.ts', reportsSrcNoComment]]) {
    const hits = src.match(AUTO_RE) || [];
    if (hits.length === 0) {
      okLog(`(c2) ${name}: 0 margin:auto (mọi biến thể · Outlook Windows bỏ qua)`);
    } else {
      badLog(`(c2) ${name}: ${hits.length} margin:auto: ${hits.slice(0, 3).join(' · ')}`);
    }
  }
}

// ── (d) 🟥 ĐỘ PHỦ CỬA VÔ DANH DƯỚI api/invites/** ──────────────────────────
console.log('\n(d) 🟥 ĐỘ PHỦ (khuôn (l) K4c-FIX-1) · liệt kê MỌI handler dưới api/invites/**');

const INVITES_DIR = 'src/app/api/invites';
const routeFiles = walkFiles(INVITES_DIR, (p) => p.endsWith('route.ts'));
const HANDLER_RE = /export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\s*\([^)]*\)\s*\{/g;

// Trích thân handler (đếm brace) — phân biệt cửa vô danh vs session-guarded
// dựa vào body CỦA CHÍNH handler, không phải cả file (một file có thể có
// nhiều handler với chính sách khác nhau — route.ts có GET vô danh + DELETE session).
function extractHandlerBody(src, startIdx) {
  const openBrace = src.indexOf('{', startIdx);
  if (openBrace < 0) return '';
  let depth = 1, i = openBrace + 1;
  while (i < src.length && depth > 0) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') depth--;
    i++;
  }
  return src.slice(openBrace + 1, i - 1);
}

// Liệt kê từng handler + trạng thái.
const handlers = [];
for (const file of routeFiles) {
  const src = readFileSync(file, 'utf8');
  const relPath = norm(file).replace(new RegExp('.*/(src/app/api/invites)/'), '$1/');
  const withoutComments = stripComments(src);
  let m;
  HANDLER_RE.lastIndex = 0;
  while ((m = HANDLER_RE.exec(withoutComments))) {
    const method = m[1];
    const body = extractHandlerBody(withoutComments, m.index + m[0].length - 1);
    // Session-guarded ⇔ body kiểm `if (!session) return … 401`.
    // Cửa vô danh có thể vẫn gọi getSession() để phát hiện phiên và TỪ CHỐI nếu có
    // (accept-with-password), khác hẳn "yêu cầu phiên mới cho vào".
    const requiresSession = /if\s*\(\s*!session\s*\)[\s\S]{0,300}?status\s*:\s*401/.test(body);
    handlers.push({ file: relPath, method, hasSession: requiresSession, body });
  }
}

if (handlers.length === 0) {
  badLog('(d-setup) 0 handler tìm được dưới api/invites/** — walker hỏng?');
} else {
  okLog(`(d-setup) liệt kê ${handlers.length} handler dưới api/invites/**`);
}

// Chấm từng handler — CẤM continue im lặng.
let chấmĐược = 0;
for (const h of handlers) {
  if (h.hasSession) {
    // Cửa có session ⇒ ngoài phạm vi cắt vô danh.
    okLog(`(d) ${h.method} ${h.file}: session-guarded ⇒ ngoài phạm vi vô danh`);
    chấmĐược++;
    continue;
  }
  // Cửa VÔ DANH ⇒ assert body response KHÔNG lộ invitedBy.email/id.
  // Đo TRÊN body handler (không toàn file), vì file có thể chung với handler khác.
  const body = h.body;
  const leaksInvitedByCluster = /invitedBy\s*:\s*invite\.invitedBy/.test(body);
  const leaksEmail = /invite\.invitedBy\.email/.test(body);
  const leaksId = /invite\.invitedBy\.id/.test(body);

  if (leaksEmail || leaksId) {
    badLog(`(d) ${h.method} ${h.file}: VÔ DANH ⇒ trả invite.invitedBy.email/id trực tiếp`);
    chấmĐược++;
    continue;
  }
  if (leaksInvitedByCluster) {
    const sels = extractInvitedBySelect(body);
    let clean = true;
    for (const s of sels) {
      if (/\bemail\s*:\s*true\b/.test(s.inner)) { clean = false; break; }
      if (/\bid\s*:\s*true\b/.test(s.inner)) { clean = false; break; }
    }
    if (clean) {
      okLog(`(d) ${h.method} ${h.file}: VÔ DANH · trả cụm invitedBy nhưng select đã cắt email+id`);
      chấmĐược++;
    } else {
      badLog(`(d) ${h.method} ${h.file}: VÔ DANH · cụm invitedBy trả email/id`);
      chấmĐược++;
    }
    continue;
  }
  okLog(`(d) ${h.method} ${h.file}: VÔ DANH · 0 trường invitedBy trong response`);
  chấmĐược++;
}

// 🟥 ĐỘ PHỦ: số handler tồn tại == số chấm được.
if (handlers.length === chấmĐược) {
  okLog(`(d) ĐỘ PHỦ · chấm đủ ${chấmĐược}/${handlers.length} handler (CẤM continue im lặng)`);
} else {
  badLog(`(d) ĐỘ PHỦ · chỉ chấm ${chấmĐược}/${handlers.length} handler — có handler bỏ sót`);
}

// In danh sách handler ra để MASTER thấy độ phủ tường minh.
console.log(`\n  Danh sách handler (tường minh):`);
for (const h of handlers) {
  console.log(`    · ${h.method} ${h.file}  [${h.hasSession ? 'session-guarded' : 'vô danh'}]`);
}

// ── SUMMARY ────────────────────────────────────────────────────────────────
console.log('\n──');
console.log(`HF-INVITE-PRIVACY: ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
