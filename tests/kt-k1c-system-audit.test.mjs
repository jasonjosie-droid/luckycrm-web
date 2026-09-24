// K1c · SỔ NHẬT KÝ — Block 3 (D466) SINGLE-LEDGER guard (was: TÁCH SỔ MASTERMIND).
//
// Bối cảnh: K1c (14/08 · D61/D68/D78) đã TÁCH một sổ `SystemAuditLog` ẩn (Mastermind-
// only) khỏi `AuditLog` chung. Block 3 (D466 · Jason "xoá dòng cũ, chỉ giữ AuditLog đi
// tiếp") GỠ HẲN sổ ẩn đó: bỏ model, bỏ nhánh writer `goSystem` trong audit.ts, bỏ
// reader `MastermindSection`, thêm migration DROP TABLE. Guard này nay pin bất biến
// SỔ DUY NHẤT, đồng thời GIỮ các bất biến còn hiệu lực (AuditLog shape · single writer
// whitelist · nav counts · 6 elevatedOnly).
//
// 6 nhóm bất biến:
//   (a) schema.prisma KHÔNG còn `model SystemAuditLog` · `model AuditLog` KHÔNG đổi
//   (b) audit.ts một đích ghi — không isElevated/goSystem/RESTRICTED_ROUTE routing,
//       không systemAuditLog, gọi `<client>.auditLog.create`
//   (c) 🟥 audit-log/page.tsx — KHÔNG còn `systemAuditLog` / `MastermindSection`;
//       main query chạm `prisma.auditLog.findMany`
//   (d) nav-data.ts: /audit-log founderOnly · elevatedOnly = 6 · founderOnly = 10
//   (e) ÂM · 6 mục elevatedOnly còn lại — neo đúng 6 href
//   (f) migration DROP TABLE "SystemAuditLog" tồn tại (D466 · rows NOT migrated)
//
// stripComments TRƯỚC khi regex — header các file nhắc chữ trong đoạn giải thích;
// không strip guard tự bắn.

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

// ─── (a) Block 3 · D466: SystemAuditLog model GONE · AuditLog unchanged ──────
console.log('\n▪ (a) Block 3 (D466): `model SystemAuditLog` removed · `model AuditLog` KHÔNG đổi');

assert(
  !/model\s+SystemAuditLog\b/.test(schemaRaw),
  '(a1) 🟥 D466: schema.prisma KHÔNG còn `model SystemAuditLog` (sổ ẩn đã gỡ)',
);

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

// ─── (b) Block 3 · D466: audit.ts single-path — no goSystem branch ───────────
console.log('\n▪ (b) Block 3 (D466): audit.ts một sổ — không nhánh isElevated/goSystem/systemAuditLog');

// (b1) không còn định tuyến theo isElevated / goSystem
assert(
  !/isElevated/.test(auditCode) && !/goSystem/.test(auditCode),
  '(b1) 🟥 audit.ts KHÔNG còn định tuyến theo isElevated / goSystem',
);

// (b2) không còn nhánh ACCESS.RESTRICTED_ROUTE
assert(
  !/RESTRICTED_ROUTE/.test(auditCode),
  '(b2) 🟥 audit.ts KHÔNG còn nhánh ACCESS.RESTRICTED_ROUTE',
);

// (b3) không còn tham chiếu systemAuditLog (một đích ghi duy nhất)
assert(
  !/systemAuditLog/.test(auditCode),
  '(b3) 🟥 audit.ts KHÔNG tham chiếu systemAuditLog (một đích ghi DUY NHẤT)',
);

// (b4) writer vẫn gọi `<client>.auditLog.create` — sổ audit DUY NHẤT (tx-aware K3b V7d)
assert(
  /(?:prisma|client)\.auditLog\.create/.test(auditCode),
  '(b4) audit.ts gọi `<client>.auditLog.create` (sổ audit DUY NHẤT · tx-aware · K3b V7d)',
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

// ─── (c) 🟥 Block 3 · D466: audit-log/page.tsx — no SystemAuditLog reader ─────
console.log('\n▪ (c) 🟥 Block 3 (D466): audit-log/page.tsx KHÔNG còn systemAuditLog / MastermindSection');

// (c1) toàn file KHÔNG còn systemAuditLog
assert(
  !/systemAuditLog/.test(pageCode),
  '(c1) 🟥 page.tsx KHÔNG còn `systemAuditLog` (reader ẩn đã gỡ)',
);
// (c1b) toàn file KHÔNG còn MastermindSection
assert(
  !/MastermindSection/.test(pageCode),
  '(c1b) 🟥 page.tsx KHÔNG còn `MastermindSection`',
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

// (c5)(c6) removed — MastermindSection + prisma.systemAuditLog.findMany no longer
// exist (Block 3 · D466). (c1)/(c1b) above assert their absence file-wide.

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

// ─── (f) Block 3 · D466: migration DROP TABLE "SystemAuditLog" tồn tại ────────
console.log('\n▪ (f) Block 3 (D466): migration DROP TABLE "SystemAuditLog" tồn tại');
{
  const MIGRATIONS_DIR = join(ROOT, 'prisma/migrations');
  const dropPresent = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((ent) => ent.isDirectory())
    .map((ent) => {
      try { return readFileSync(join(MIGRATIONS_DIR, ent.name, 'migration.sql'), 'utf8'); }
      catch { return ''; }
    })
    .some((sql) => /DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?"SystemAuditLog"/i.test(sql));
  assert(dropPresent, '(f) có migration DROP TABLE "SystemAuditLog" (D466 · rows NOT migrated)');
}

console.log('');
console.log(`==================================`);
console.log(`  ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
