// K1c · TÁCH SỔ NHẬT KÝ MASTERMIND (2026-08-14) — source-truth guard 5 nhóm.
//
// Bối cảnh: baseline K1b `cb85bc8` — auth.ts gate → audit() →
// prisma.auditLog.create ghi tên trang Mastermind-only vào `AuditLog` chung mỗi
// lần bị dò (`ACCESS.RESTRICTED_ROUTE`). D78 mở `/audit-log` cho Founder ⇒ vỡ D45
// ("Founder không được biết Mastermind tồn tại"). K1c (D61 · D68 · D78 · D79):
// tách bảng `SystemAuditLog` + route writer + delete lịch sử + đổi gate trang.
//
// 5 nhóm bất biến:
//   (a) schema.prisma có `model SystemAuditLog` · `model AuditLog` KHÔNG đổi khi
//       so với git show <cha>:prisma/schema.prisma (0 dòng delta trong khối)
//   (b) audit.ts định tuyến đủ 2 điều kiện — `session?.isElevated === true` VÀ
//       `entry.action === 'ACCESS.RESTRICTED_ROUTE'` · gọi cả 2 bảng
//   (c) 🟥 ÂM · quan trọng nhất: audit-log/page.tsx — `systemAuditLog` không xuất
//       hiện trong body AuditLogPage; <MastermindSection guarded by session.isElevated;
//       prisma.systemAuditLog.findMany chỉ trong MastermindSection
//   (d) nav-data.ts: /audit-log có founderOnly (không elevatedOnly) · elevatedOnly = 6
//       (từ 7) · founderOnly = 7 (từ 6)
//   (e) ÂM · chống hồi quy D78: 6 mục kia vẫn elevatedOnly — neo đúng 6 href
//
// stripComments TRƯỚC khi regex — header các file nhắc chữ `systemAuditLog`/
// `session.isElevated`/`founderOnly` trong đoạn giải thích; không strip guard tự bắn.
//
// Nghiệm thu ĐỎ→XANH bằng ≥2 cặp đột biến 2 chiều — dán RAW ĐỎ + XANH trong ship
// report. Revert bằng `cp` từ scratchpad NGOÀI lucky-crm/ — CẤM `git checkout --`.

import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, join as joinPath } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const SCHEMA_PATH   = join(ROOT, 'prisma/schema.prisma');
const AUDIT_PATH    = join(ROOT, 'src/lib/audit.ts');
const PAGE_PATH     = join(ROOT, 'src/app/(dash)/audit-log/page.tsx');
const NAV_PATH      = join(ROOT, 'src/components/shell/nav-data.ts');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K1c · TÁCH SỔ NHẬT KÝ MASTERMIND guard');

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

// Match { at pos idx → return index of the balancing } (or -1)
function findBalanced(src, idx) {
  if (src[idx] !== '{') return -1;
  let depth = 0;
  for (let i = idx; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) return i; }
  }
  return -1;
}

const schemaRaw = readFileSync(SCHEMA_PATH, 'utf8');
const auditCode = stripComments(readFileSync(AUDIT_PATH, 'utf8'));
const pageCode  = stripComments(readFileSync(PAGE_PATH, 'utf8'));
const navCode   = stripComments(readFileSync(NAV_PATH, 'utf8'));

// ─── (a) schema.prisma có SystemAuditLog · AuditLog 0 delta ──────────────────
console.log('\n▪ (a) schema.prisma có `model SystemAuditLog` · `model AuditLog` KHÔNG đổi');

const sysModelMatch = schemaRaw.match(/model\s+SystemAuditLog\s*\{[\s\S]*?\n\}/);
assert(!!sysModelMatch, '(a1) schema.prisma có `model SystemAuditLog { … }`');

// Nội dung khối phải có đủ 8 field + 3 index như AuditLog
if (sysModelMatch) {
  const body = sysModelMatch[0];
  const requiredFields = ['id', 'userId', 'userEmail', 'action', 'target', 'targetId', 'metaJson', 'ipAddress', 'createdAt'];
  const missing = requiredFields.filter((f) => !new RegExp(`\\b${f}\\s`, 'm').test(body));
  assert(missing.length === 0, `(a2) SystemAuditLog có đủ 9 field (missing: ${JSON.stringify(missing)})`);
  const idxCount = (body.match(/@@index\(/g) || []).length;
  assert(idxCount === 3, `(a3) SystemAuditLog có 3 @@index (thấy ${idxCount})`);
}

// (a4) AuditLog KHÔNG đổi — WHITELIST TUYỆT ĐỐI 9 field + 3 index.
// K1c-FIX-2 (14/08): bản trước dùng git show với parent revision để so byte-equal
// — LOCAL XANH (full clone) nhưng CI ĐỎ vì actions/checkout@v4 shallow-clone
// (fetch-depth=1), parent revision unreachable. Chuyển sang whitelist tuyệt đối:
// encode NGUYÊN VĂN 9 field (name + type — bắt cả nullable `?`) và 3 index vào
// test. Bất kỳ ai thêm/xoá/đổi type field hoặc thêm/xoá index ⇒ ĐỎ. Không còn
// dependency vào git history — cùng lệnh chạy được ở mọi môi trường clone.
const AUDITLOG_FIELDS_WHITELIST = [
  { name: 'id',        type: 'Int' },
  { name: 'userId',    type: 'Int?' },
  { name: 'userEmail', type: 'String?' },
  { name: 'action',    type: 'String' },
  { name: 'target',    type: 'String?' },
  { name: 'targetId',  type: 'String?' },
  { name: 'metaJson',  type: 'String?' },
  { name: 'ipAddress', type: 'String?' },
  { name: 'createdAt', type: 'DateTime' },
];
const AUDITLOG_INDEXES_WHITELIST = ['action', 'createdAt', 'userId'].sort();

const auditModelMatch = schemaRaw.match(/model\s+AuditLog\s*\{([\s\S]*?)\n\}/);
assert(!!auditModelMatch, '(a4a) tìm thấy khối `model AuditLog { … }` trong schema');

if (auditModelMatch) {
  const body = auditModelMatch[1];
  // Field lines: `<name>  <type>  <attrs?>` — bỏ dòng directive `@@…` và dòng rỗng.
  // 🟥 Dùng [ \t] thay \s trong trailing attr group — nếu dùng `\s+.*` thì `\s+`
  // eat luôn `\n` (newline là whitespace) rồi `.*` gộp dòng kế ⇒ regex nhảy cách.
  const fieldRe = /^[ \t]*(\w+)[ \t]+(\S+)(?:[ \t]+.*)?$/gm;
  const foundFields = [];
  for (const m of body.matchAll(fieldRe)) {
    const [, name, type] = m;
    if (name.startsWith('@')) continue;
    foundFields.push({ name, type });
  }

  assert(
    foundFields.length === AUDITLOG_FIELDS_WHITELIST.length,
    `(a4b) AuditLog có đúng ${AUDITLOG_FIELDS_WHITELIST.length} field (thấy ${foundFields.length}: ${JSON.stringify(foundFields.map((f) => f.name))})`,
  );

  // Match TỪNG field theo tên + type (bắt cả nullable ?).
  for (const expected of AUDITLOG_FIELDS_WHITELIST) {
    const actual = foundFields.find((f) => f.name === expected.name);
    assert(
      !!actual && actual.type === expected.type,
      `(a4c) AuditLog.${expected.name} type = ${expected.type} (thấy ${actual ? actual.type : '(MISSING)'})`,
    );
  }
  // Không cho phép field lạ (chống ai thêm cột bí mật vào AuditLog)
  for (const actual of foundFields) {
    assert(
      AUDITLOG_FIELDS_WHITELIST.some((f) => f.name === actual.name),
      `(a4d) AuditLog KHÔNG có field ngoài whitelist (thấy '${actual.name}')`,
    );
  }

  // 3 @@index theo whitelist
  const foundIndexes = [...body.matchAll(/@@index\(\s*\[\s*(\w+)\s*\]\s*\)/g)].map((m) => m[1]).sort();
  assert(
    JSON.stringify(foundIndexes) === JSON.stringify(AUDITLOG_INDEXES_WHITELIST),
    `(a4e) AuditLog có đúng 3 @@index ${JSON.stringify(AUDITLOG_INDEXES_WHITELIST)} (thấy ${JSON.stringify(foundIndexes)})`,
  );
}

// ─── (b) audit.ts định tuyến đủ 2 điều kiện ──────────────────────────────────
console.log('\n▪ (b) audit.ts định tuyến — isElevated VÀ ACCESS.RESTRICTED_ROUTE');

// (b1) điều kiện isElevated có trong biểu thức định tuyến
assert(
  /session\?\.isElevated\s*===\s*true/.test(auditCode),
  '(b1) audit.ts có điều kiện `session?.isElevated === true`',
);

// (b2) điều kiện ACCESS.RESTRICTED_ROUTE có trong biểu thức định tuyến
assert(
  /entry\.action\s*===\s*'ACCESS\.RESTRICTED_ROUTE'/.test(auditCode),
  "(b2) audit.ts có điều kiện `entry.action === 'ACCESS.RESTRICTED_ROUTE'`",
);

// (b3) hai điều kiện nối bằng `||` (đủ 2 điều kiện, không phải 1)
const routingRe = /(?:session\?\.isElevated\s*===\s*true[\s\S]{0,80}?\|\|[\s\S]{0,80}?entry\.action\s*===\s*'ACCESS\.RESTRICTED_ROUTE'|entry\.action\s*===\s*'ACCESS\.RESTRICTED_ROUTE'[\s\S]{0,80}?\|\|[\s\S]{0,80}?session\?\.isElevated\s*===\s*true)/;
assert(
  routingRe.test(auditCode),
  '(b3) hai điều kiện nối bằng `||` (chấp nhận cả 2 thứ tự vế)',
);

// (b4) writer gọi cả 2 bảng — chứng minh có phân nhánh.
// K3b V7d (2026-08-15): audit.ts chấp nhận optional `tx?` (Prisma tx client) → cho phép
// ghi TRONG cùng $transaction với lệnh sửa (D91). Client giờ là `tx ?? prisma`, gọi qua
// `client.systemAuditLog.create` (thay vì `prisma.systemAuditLog.create` cứng).
// Guard nới nhận cả `prisma.` lẫn `client.` — cùng invariant "có 2 nhánh gọi 2 bảng".
assert(
  /(?:prisma|client)\.systemAuditLog\.create/.test(auditCode),
  '(b4a) audit.ts gọi `<client>.systemAuditLog.create` (tx-aware · K3b V7d)',
);
assert(
  /(?:prisma|client)\.auditLog\.create/.test(auditCode),
  '(b4b) audit.ts gọi `<client>.auditLog.create` (giữ nhật ký chung · tx-aware · K3b V7d)',
);

// (b5) 🟥 KT K1c-FIX-1 (2026-08-14): whitelist writer `prisma.auditLog.create`
// TRÊN TOÀN `src/`. K1c dựng bộ định tuyến ở audit.ts, nhưng bất biến "dòng nhạy
// cảm không lọt sổ chung" chỉ đứng vững nếu MỌI writer đi qua `audit()`. Whitelist
// 3 file có từ baseline (Phase B/C · vô hại vì action là whitelist cứng — export/
// dashboard.view/analytics-hub.*.view) — ai đó thêm writer mới bỏ qua định tuyến
// ⇒ ĐỎ · thông báo nêu rõ phải gọi `audit()` thay vì `prisma.auditLog.create`.
const AUDIT_WRITER_WHITELIST = [
  'src/app/api/analytics-hub/export/route.ts',
  'src/app/api/audit/log/route.ts',
  'src/lib/audit.ts',
].sort();

function scanAuditWriters(dir) {
  const found = new Set();
  const walk = (d) => {
    for (const ent of readdirSync(d, { withFileTypes: true })) {
      const full = joinPath(d, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile() && /\.(ts|tsx|mjs|cjs|js)$/.test(ent.name)) {
        const raw = readFileSync(full, 'utf8');
        // stripComments để không bắt ví dụ trong khối comment/JSDoc.
        // K3b V7d (2026-08-15): audit.ts đã đổi `prisma.auditLog.create` → `client.auditLog.create`
        // (client = tx ?? prisma). Guard scan cả 2 pattern để duy trì invariant "chỉ 3 writer whitelist".
        const stripped = stripComments(raw);
        if (/prisma\.auditLog\.create\s*\(/.test(stripped) || /client\.auditLog\.create\s*\(/.test(stripped)) {
          // Chuẩn hoá path: relative to lucky-crm/ + POSIX separator
          const rel = full.slice(ROOT.length + 1).split(/[\\/]/).join('/');
          found.add(rel);
        }
      }
    }
  };
  walk(dir);
  return [...found].sort();
}

const foundWriters = scanAuditWriters(join(ROOT, 'src'));
const extra   = foundWriters.filter((f) => !AUDIT_WRITER_WHITELIST.includes(f));
const missing = AUDIT_WRITER_WHITELIST.filter((f) => !foundWriters.includes(f));

assert(
  extra.length === 0,
  `(b5a) 🟥 KHÔNG writer mới ngoài whitelist. THỪA: ${JSON.stringify(extra)}. Fix: gọi \`audit()\` thay vì \`prisma.auditLog.create\` trực tiếp — nếu không, hành động sẽ bỏ qua bộ định tuyến K1c và ghi thẳng vào sổ chung, mất bất biến D45+D61.`,
);
assert(
  missing.length === 0,
  `(b5b) whitelist còn đủ 3 writer (writer bị xoá thì whitelist phải cập nhật có chủ đích). THIẾU: ${JSON.stringify(missing)}`,
);

// ─── (c) 🟥 ÂM: systemAuditLog CHỈ trong nhánh có session.isElevated ────────────
console.log('\n▪ (c) 🟥 ÂM · audit-log/page.tsx: systemAuditLog chỉ trong nhánh guarded');

// (c1) prisma.systemAuditLog.findMany tồn tại trong file (nếu không có nghĩa
// component ẩn hoàn toàn — sai spec V4)
assert(
  /prisma\.systemAuditLog\.findMany/.test(pageCode),
  '(c1) page.tsx có `prisma.systemAuditLog.findMany` (mục Mastermind tồn tại)',
);

// (c2) Trích body function AuditLogPage bằng bracket matching · giữ nguyên
// vị trí tuyệt đối để tra ngược lên khoảng đứng trước match.
const pageFnStart = pageCode.match(/export\s+default\s+async\s+function\s+AuditLogPage\s*\([^)]*\)\s*\{/);
assert(!!pageFnStart, '(c2a) tìm thấy signature `export default async function AuditLogPage(...) {`');
if (pageFnStart) {
  const bodyStart = pageFnStart.index + pageFnStart[0].length - 1; // vị trí `{`
  const bodyEnd = findBalanced(pageCode, bodyStart);
  assert(bodyEnd > 0, '(c2b) bracket match tìm được `}` đóng function AuditLogPage');
  if (bodyEnd > 0) {
    const auditPageBody = pageCode.slice(bodyStart, bodyEnd + 1);
    // (c3) main function body KHÔNG chứa `systemAuditLog` (bao gồm cả
    // prisma.systemAuditLog và biến systemLogs — thực ra chỉ cần khoá symbol này)
    assert(
      !/systemAuditLog/.test(auditPageBody),
      '(c3) 🟥 body AuditLogPage KHÔNG tham chiếu `systemAuditLog` (main query chỉ chạm auditLog)',
    );
    // (c4) main query dùng `prisma.auditLog.findMany`
    assert(
      /prisma\.auditLog\.findMany/.test(auditPageBody),
      '(c4) body AuditLogPage có `prisma.auditLog.findMany` (nguồn danh sách chính)',
    );
  }
}

// (c5) Mọi tham chiếu <MastermindSection …> trong file PHẢI đứng sau
// `session.isElevated` (bên trong tối đa 40 ký tự — đủ chỗ cho `session.isElevated ? ` hay
// `session.isElevated && `). Nếu không có ref nào ⇒ mục Mastermind mồ côi ⇒ (c1) đã bắt.
const refRe = /<MastermindSection\b/g;
const refs = [...pageCode.matchAll(refRe)];
assert(refs.length >= 1, '(c5a) có ít nhất 1 ref `<MastermindSection …>` trong page');
refs.forEach((r, i) => {
  const before = pageCode.slice(Math.max(0, r.index - 60), r.index);
  assert(
    /session\.isElevated\s*(?:\?|&&)/.test(before),
    `(c5b-${i}) ref <MastermindSection> #${i + 1} guarded bởi \`session.isElevated\` (? hoặc &&) trong 60 ký tự trước`,
  );
});

// (c6) prisma.systemAuditLog.findMany đứng TRONG function MastermindSection
// (không lọt ra ngoài — chứng minh cấu trúc)
const mastermindFnStart = pageCode.match(/async\s+function\s+MastermindSection\s*\([^)]*\)\s*\{/);
assert(!!mastermindFnStart, '(c6a) tìm thấy signature `async function MastermindSection(...) {`');
if (mastermindFnStart) {
  const s = mastermindFnStart.index + mastermindFnStart[0].length - 1;
  const e = findBalanced(pageCode, s);
  if (e > 0) {
    const mmBody = pageCode.slice(s, e + 1);
    assert(
      /prisma\.systemAuditLog\.findMany/.test(mmBody),
      '(c6b) `prisma.systemAuditLog.findMany` nằm trong body MastermindSection',
    );
  }
}

// ─── (d) nav-data.ts: /audit-log founderOnly · counts đổi 7↔6 · 6↔7 ─────────
console.log('\n▪ (d) nav-data.ts: /audit-log founderOnly · elevatedOnly 7→6 · founderOnly 6→7');

// (d1) /audit-log có founderOnly: true (không còn elevatedOnly)
const auditLogItemRe = /\{[^{}]*\bhref:\s*'\/audit-log'[^{}]*\}/;
const auditLogItem = navCode.match(auditLogItemRe);
assert(!!auditLogItem, "(d1a) tìm thấy item `href: '/audit-log'` trong nav-data.ts");
if (auditLogItem) {
  assert(
    /\bfounderOnly:\s*true\b/.test(auditLogItem[0]),
    '(d1b) item /audit-log có `founderOnly: true`',
  );
  assert(
    !/\belevatedOnly:\s*true\b/.test(auditLogItem[0]),
    '(d1c) item /audit-log KHÔNG còn `elevatedOnly: true`',
  );
}

// (d2) elevatedOnly count = 6 (từ 7 ở K1b)
const elevatedOnlyCount = [...navCode.matchAll(/\belevatedOnly:\s*true\b/g)].length;
assert(
  elevatedOnlyCount === 6,
  `(d2) elevatedOnly count = 6 (từ 7 baseline K1b · thấy ${elevatedOnlyCount})`,
);

// (d3) founderOnly count. K1a-NAV6 (2026-08-29 · D291·D302 §5-B γ): +/management
// founderOnly TẠM ⇒ 8 → 9. K3c wave-3 UPGRADE sang gate 2-layer permKey activity_log.
const founderOnlyCount = [...navCode.matchAll(/\bfounderOnly:\s*true\b/g)].length;
assert(
  founderOnlyCount === 10,
  `(d3) founderOnly count = 10 (K1b 6 + K1c /audit-log + K7a-v2 /settings/catalog + K1a-NAV6 /management + D468 /settings/identity-reveal · thấy ${founderOnlyCount})`,
);

// ─── (e) ÂM · chống hồi quy D78: 6 mục kia vẫn elevatedOnly ────────────────────
console.log('\n▪ (e) 🟥 ÂM · D78: 6 mục Mastermind-only còn lại giữ nguyên elevatedOnly');

const items = [...navCode.matchAll(/\{[^{}]*\bhref:\s*'([^']+)'[^{}]*\}/g)]
  .map((m) => ({ href: m[1], body: m[0] }));

const elevatedOnlyHrefs = items
  .filter((it) => /\belevatedOnly:\s*true(?=\s*[,}])/.test(it.body))
  .map((it) => it.href)
  .sort();

const expectedElevatedOnly = [
  '/backups',
  '/devices',
  '/settings/debug-playbook',
  '/settings/feature-access',
  '/settings/founder-powers',
  '/settings/pandora',
].sort();

assert(
  JSON.stringify(elevatedOnlyHrefs) === JSON.stringify(expectedElevatedOnly),
  `(e) 6 href elevatedOnly khớp đúng danh sách D78: ${JSON.stringify(expectedElevatedOnly)} (thấy ${JSON.stringify(elevatedOnlyHrefs)})`,
);

console.log('');
console.log(`==================================`);
console.log(`  ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
