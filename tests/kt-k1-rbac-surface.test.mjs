// K1 · RBAC-SURFACE (2026-08-14) — source-truth guard 4 nhóm bất biến.
//
// Bối cảnh: chuỗi IA v2 đóng ở 01d4e91 đẻ ra `/expenses` + `/treasury/fund`
// KHÔNG gác cửa vai trò. Nav chỉ khoá 1/6 mục lẽ ra leaderOnly. K1 bịt cả 3 lỗ.
//
// Bất biến kiểm 4 nhóm:
//   (a) nav-data.ts có ĐÚNG 6 leaderOnly + đúng danh sách 6 href
//   (b) 2 page có gate DƯƠNG: import helper · gọi evaluateWsRole(session, …) ·
//       gọi recordRoleEscalation với target đúng path
//   (c) 2 page + leaderboard ÂM: KHÔNG chứa showMoney (chống mượn vai — lần 7,
//       [[feedback_role_borrowing_antipattern]])
//   (d) Biểu thức gate ở ĐÚNG 1 nguồn = @/lib/rbac-gate — helper CHỨA cú pháp
//       gốc, 3 page KHÔNG khai lại hasAtLeast/getEffectiveRole (RULE-3 chống
//       [[feedback_second_copy_always_drifts]])
//
// stripComments TRƯỚC khi regex — header 2 page mới + leaderboard đều nhắc chữ
// `showMoney`/`hasAtLeast` trong đoạn CẤM; nếu không strip, guard tự bắn tay.
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều — dán RAW ĐỎ + XANH trong ship report.
// Revert đột biến bằng `cp` từ scratchpad/backup-k1-done/ — CẤM `git checkout --`.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const NAV_PATH       = join(ROOT, 'src/components/shell/nav-data.ts');
const REV_EXP_PATH   = join(ROOT, 'src/app/(dash)/expenses/page.tsx');
const FUND_PATH      = join(ROOT, 'src/app/(dash)/treasury/fund/page.tsx');
const LEADERB_PATH   = join(ROOT, 'src/app/(dash)/employees/leaderboard/page.tsx');
const RBAC_GATE_PATH = join(ROOT, 'src/lib/rbac-gate.ts');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K1 · RBAC-SURFACE guard');

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

const navCode     = stripComments(readFileSync(NAV_PATH, 'utf8'));
const revExpCode  = stripComments(readFileSync(REV_EXP_PATH, 'utf8'));
const fundCode    = stripComments(readFileSync(FUND_PATH, 'utf8'));
const leaderbCode = stripComments(readFileSync(LEADERB_PATH, 'utf8'));
const gateCode    = stripComments(readFileSync(RBAC_GATE_PATH, 'utf8'));

// ─── (a) leaderOnly = 6, đúng danh sách 6 href ───────────────────────────────
console.log('\n▪ (a) nav-data.ts leaderOnly = 6 · đúng danh sách 6 href');

// Duyệt từng item object 1 dòng (nav-data.ts convention). Regex nội thất chỉ
// khớp brace KHÔNG nested (`[^{}]*`) — bỏ qua section objects (chứa `items: [`
// nested braces). Neo VALUE literal href — không đếm substring type-declaration
// (NT4 · feedback_source_truth_guard_regex_anchors).
const items = [...navCode.matchAll(/\{[^{}]*\bhref:\s*'([^']+)'[^{}]*\}/g)]
  .map((m) => ({ href: m[1], body: m[0] }));

const leaderOnlyHrefs = items
  .filter((it) => /\bleaderOnly:\s*true(?=\s*[,}])/.test(it.body))
  .map((it) => it.href)
  .sort();

const expected = [
  '/analytics-hub',
  '/departments',
  '/payroll',
  '/reports',
  '/expenses',
  '/treasury/fund',
  '/treasury/reconciliation',  // §HF-NAV-RECON · K9a page LEADER+ (requireTreasuryRead · rbac-gate.ts) → nav leaderOnly
  '/settings/permissions',  // K6-β2b-2 · D178·D179 · Permission Console (PC v2 · L36 STAFF không thấy)
].sort();

assert(
  leaderOnlyHrefs.length === 8,
  `nav-data.ts có ĐÚNG 8 mục leaderOnly (§HF-NAV-RECON · +/treasury/reconciliation · thấy ${leaderOnlyHrefs.length}: ${JSON.stringify(leaderOnlyHrefs)})`,
);
assert(
  JSON.stringify(leaderOnlyHrefs) === JSON.stringify(expected),
  `8 href leaderOnly khớp danh sách chốt: ${JSON.stringify(expected)}`,
);

// ─── (b) 2 page có gate DƯƠNG ────────────────────────────────────────────────
console.log('\n▪ (b) 2 page có gate DƯƠNG · import helper + gọi + recordRoleEscalation target đúng');

for (const [name, code, target] of [
  ['expenses', revExpCode, '/expenses'],
  ['treasury/fund',   fundCode,   '/treasury/fund'],
]) {
  assert(
    /import\s*\{[^}]*\bevaluateWsRole\b[^}]*\}\s*from\s*['"]@\/lib\/rbac-gate['"]/.test(code),
    `${name}: import { evaluateWsRole } từ @/lib/rbac-gate`,
  );
  assert(
    /\bevaluateWsRole\s*\(\s*session\s*,/.test(code),
    `${name}: gọi evaluateWsRole(session, …) — helper chứa gate expression`,
  );
  assert(
    /import\s*\{[^}]*\brecordRoleEscalation\b[^}]*\}\s*from\s*['"]@\/lib\/access-alert['"]/.test(code),
    `${name}: import { recordRoleEscalation } từ @/lib/access-alert`,
  );
  const targetLit = target.replace(/[/]/g, '\\/');
  const escBlock = new RegExp(
    `recordRoleEscalation\\s*\\(\\s*session\\s*,\\s*\\{[^}]*target:\\s*['"]${targetLit}['"]`,
  );
  assert(
    escBlock.test(code),
    `${name}: recordRoleEscalation với target='${target}' (audit + Telegram SECURITY)`,
  );
}

// ─── (c) 2 page + leaderboard ÂM: KHÔNG chứa showMoney ───────────────────────
console.log('\n▪ (c) 2 page + leaderboard ÂM: KHÔNG khai showMoney (chống mượn vai — lần 7)');

for (const [name, code] of [
  ['expenses', revExpCode],
  ['treasury/fund',   fundCode],
  ['leaderboard',     leaderbCode],
]) {
  assert(
    !/\bshowMoney\b/.test(code),
    `${name}: 0 hit showMoney trong CODE (comment đã strip)`,
  );
}

// ─── (d) Biểu thức gate ở ĐÚNG 1 nguồn = @/lib/rbac-gate ─────────────────────
console.log('\n▪ (d) Biểu thức gate ở đúng 1 nguồn — @/lib/rbac-gate');

// (d1) Helper CHỨA biểu thức gốc: session.isSystem || (!!wsRole && hasAtLeast(wsRole, …))
assert(
  /session\.isSystem\s*\|\|\s*\(\s*!!\s*wsRole\s*&&\s*hasAtLeast\s*\(\s*wsRole\s*,/.test(gateCode),
  'helper rbac-gate.ts CHỨA cú pháp gốc: session.isSystem || (!!wsRole && hasAtLeast(wsRole, …))',
);

// (d2) 3 page KHÔNG khai lại hasAtLeast/getEffectiveRole — chống bản-thứ-hai.
for (const [name, code] of [
  ['expenses', revExpCode],
  ['treasury/fund',   fundCode],
  ['leaderboard',     leaderbCode],
]) {
  assert(
    !/\bhasAtLeast\s*\(/.test(code),
    `${name}: KHÔNG khai lại hasAtLeast (RULE-3 · dùng helper)`,
  );
  assert(
    !/\bgetEffectiveRole\s*\(/.test(code),
    `${name}: KHÔNG gọi getEffectiveRole (lộ thân biểu thức)`,
  );
}

// (d3) Leaderboard cũng dùng cùng helper — chứng minh 3 nơi cùng 1 nguồn.
assert(
  /import\s*\{[^}]*\bevaluateWsRole\b[^}]*\}\s*from\s*['"]@\/lib\/rbac-gate['"]/.test(leaderbCode),
  'leaderboard: cùng import { evaluateWsRole } từ @/lib/rbac-gate (K1 refactor V2)',
);

// (d4) K1-FIX-1 · rbac-gate.ts là FILE DUY NHẤT trong src/lib/ khai THÂN biểu
// thức 3 mảnh `session.isSystem || (!!wsRole && hasAtLeast(wsRole, min))`.
// Neo đúng phạm vi K1 = tầng lib. KHÔNG kỳ vọng gom sạch src/app/ — 7 chỗ
// baseline (analytics-hub/{commission,expense,net-profit,top-projects}/page.tsx ·
// commission/page.tsx · api/analytics-hub/export/route.ts × 2) đã đăng ký ở
// PLAN §5 K6 V2, ngoài phạm vi K1.
function walkTs(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walkTs(p, acc);
    else if (/\.tsx?$/.test(name) && !name.endsWith('.d.ts')) acc.push(p);
  }
  return acc;
}
const FULL_GATE = /session\.isSystem\s*\|\|\s*\(\s*!!\s*wsRole\s*&&\s*hasAtLeast\s*\(\s*wsRole\s*,/;
const libHits = walkTs(join(ROOT, 'src/lib'))
  .filter((p) => FULL_GATE.test(stripComments(readFileSync(p, 'utf8'))));
assert(
  libHits.length === 1 && libHits[0].endsWith('rbac-gate.ts'),
  `(d4) src/lib/ có ĐÚNG 1 file khai thân gate 3 mảnh — mong rbac-gate.ts, thấy: ${libHits.map((p) => p.replace(ROOT, '').replace(/\\/g, '/')).join(' · ') || '(rỗng)'}`,
);

console.log('');
console.log(`==================================`);
console.log(`  ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
