// §K6-β3-b · nối hasPermission('commission') vào 3 caller mask (D170·D171·D203).
//
// Bất biến 2 vế (D203) — quyền hiển thị money đọc từ `Permission` bảng, KHÔNG
// từ bậc vai hard-code:
//   VẾ 1 · CALLER   — 3 file (offers/list.ts · dashboard/fetch-data.ts ·
//                     cockpit/fetch-data.ts) tính `showMoney`/`moneyVisible`
//                     bằng `hasPermission(session, 'commission')` · CẤM
//                     `hasWsRole('LEADER')` · CẤM `role !== 'STAFF'` cho biến money
//   VẾ 2 · CONSUMER — signature β3-a giữ nguyên (`maskOfferForMember(row, showMoney)`
//                     · `maskMoneyRow(row, moneyVisible)` · `maskFields(row, fields, visible)`)
//
// Ranh giới với các test khác:
//   - β3-a foundation (helper + 2 wrapper) đã có `kt-k6b3a-mask-foundation.test.mjs`.
//   - test NÀY chỉ soi 3 file caller + verify signature β3-a chưa đổi.
//
// ┌── BẢNG MỆNH ĐỀ (D177 · N mệnh đề ⇒ N đột biến) ────────────────────────
// │ W-1  · VẾ 1 DƯƠNG · F1 · offers/list.ts khai báo `showMoney` gọi
// │        `hasPermission(session, 'commission')` (permKey CỤ THỂ · chống typo)
// │ W-2  · VẾ 1 DƯƠNG · F2 · dashboard/fetch-data.ts khai báo `moneyVisible`
// │        gọi `hasPermission(session, 'commission')`
// │ W-3  · VẾ 1 DƯƠNG · F3a · cockpit/fetch-data.ts khai báo `moneyVisible`
// │        thứ NHẤT (buildContext) gọi `hasPermission(session, 'commission')`
// │ W-4  · VẾ 1 DƯƠNG · F3b · cockpit/fetch-data.ts khai báo `moneyVisible`
// │        thứ HAI (workspace summary path) gọi `hasPermission(session, 'commission')`
// │ W-5  · VẾ 1 ÂM · F1 · offers/list.ts KHÔNG dùng `hasWsRole(session,'LEADER')`
// │        CHO biến `showMoney` (pattern non-money OK · CẤM cho biến này)
// │ W-6  · VẾ 1 ÂM · F2 · dashboard/fetch-data.ts KHÔNG dùng `role !== 'STAFF'`
// │        CHO biến `moneyVisible` (L400 mask email inverse OK · giữ)
// │ W-7  · VẾ 1 ÂM · F3 · cockpit/fetch-data.ts KHÔNG dùng `role !== 'STAFF'`
// │        CHO biến `moneyVisible` (2 chỗ)
// │ W-8  · VẾ 2 · signature `maskFields(row, fields, visible)` β3-a giữ
// │ W-9  · VẾ 2 · signature `maskOfferForMember(row, showMoney)` β3-a giữ
// │ W-10 · VẾ 2 · signature `maskMoneyRow(row, moneyVisible)` β3-a giữ
// │ W-11 · Import `hasPermission` từ `@/lib/permissions/server` hoặc
// │        `../permissions/server` (CỬA 1 · D171)
// │
// │ 🟥 SÀN ĐỘT BIẾN (D177):
// │   ĐB-ⓐ · offers/list.ts đảo về `hasWsRole(session,'LEADER')` ⇒ W-1 + W-5 ĐỎ
// │   ĐB-ⓑ · dashboard/fetch-data.ts đảo về `role !== 'STAFF'` ⇒ W-2 + W-6 ĐỎ
// │   ĐB-ⓒ · cockpit/fetch-data.ts L131 đảo về `role !== 'STAFF'` ⇒ W-3 + W-7 ĐỎ
// │   ĐB-ⓓ · đổi permKey `'commission'` → `'totalPay'` ở F1 ⇒ W-1 ĐỎ (chống typo permKey lạ)
// │   ĐB-ⓔ · bản gốc ⇒ XANH toàn bộ
// │
// │ Ô "không dựng nổi đột biến": KHÔNG có.
// └────────────────────────────────────────────────────────────────────────

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const OFFERS_LIST_PATH = join(ROOT, 'src/lib/offers/list.ts');
const DASH_FETCH_PATH = join(ROOT, 'src/lib/dashboard/fetch-data.ts');
const COCKPIT_FETCH_PATH = join(ROOT, 'src/lib/cockpit/fetch-data.ts');
const OFFERS_MASK_PATH = join(ROOT, 'src/lib/offers/mask.ts');
const COCKPIT_MASK_PATH = join(ROOT, 'src/lib/cockpit/mask.ts');
const HELPER_PATH = join(ROOT, 'src/lib/permissions/mask.ts');

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/§K6-β3-b · nối hasPermission caller — VẾ 1 (caller) + VẾ 2 (β3-a giữ)');

for (const p of [OFFERS_LIST_PATH, DASH_FETCH_PATH, COCKPIT_FETCH_PATH,
                  OFFERS_MASK_PATH, COCKPIT_MASK_PATH, HELPER_PATH]) {
  if (!existsSync(p)) bad(`prep · file thiếu: ${p}`);
}

// ─── Helper · strip line comments cho scan ÂM (không dính chú thích) ────
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

// ─── Helper · trích khai báo biến kèm expression ─────────────────────────
// Ví dụ: `const showMoney = await hasPermission(session, 'commission');`
// Match: `const <varName> = <bất kỳ expression đến `;`>`
function extractVarDecl(src, varName) {
  const noComments = stripComments(src);
  const re = new RegExp(
    `\\bconst\\s+${varName}\\s*=\\s*([^;]+);`,
    'g',
  );
  const matches = [];
  let m;
  while ((m = re.exec(noComments)) !== null) {
    matches.push(m[1].trim());
  }
  return matches;
}

// ═══ W-1 · F1 · offers/list.ts showMoney gọi hasPermission('commission') ═
{
  const src = readFileSync(OFFERS_LIST_PATH, 'utf8');
  const decls = extractVarDecl(src, 'showMoney');
  assert(decls.length === 1, `W-1a · F1 · offers/list.ts có ĐÚNG 1 khai báo showMoney, got ${decls.length}`);
  if (decls.length === 1) {
    assert(
      /\bhasPermission\s*\(\s*session\s*,\s*['"]commission['"]\s*\)/.test(decls[0]),
      `W-1b · F1 · showMoney = await hasPermission(session, 'commission'), got: ${JSON.stringify(decls[0])}`,
    );
  }
}

// ═══ W-2 · F2 · dashboard/fetch-data.ts moneyVisible gọi hasPermission ═══
{
  const src = readFileSync(DASH_FETCH_PATH, 'utf8');
  const decls = extractVarDecl(src, 'moneyVisible');
  assert(decls.length === 1, `W-2a · F2 · dashboard/fetch-data.ts có ĐÚNG 1 khai báo moneyVisible, got ${decls.length}`);
  if (decls.length === 1) {
    assert(
      /\bhasPermission\s*\(\s*session\s*,\s*['"]commission['"]\s*\)/.test(decls[0]),
      `W-2b · F2 · moneyVisible = await hasPermission(session, 'commission'), got: ${JSON.stringify(decls[0])}`,
    );
  }
}

// ═══ W-3·W-4 · F3 · cockpit/fetch-data.ts moneyVisible × 2 chỗ ═════════
{
  const src = readFileSync(COCKPIT_FETCH_PATH, 'utf8');
  const decls = extractVarDecl(src, 'moneyVisible');
  assert(decls.length === 2, `W-3a · F3 · cockpit/fetch-data.ts có ĐÚNG 2 khai báo moneyVisible (buildContext + workspace summary), got ${decls.length}`);
  if (decls.length === 2) {
    assert(
      /\bhasPermission\s*\(\s*session\s*,\s*['"]commission['"]\s*\)/.test(decls[0]),
      `W-3b · F3a · moneyVisible (1) = await hasPermission(session, 'commission'), got: ${JSON.stringify(decls[0])}`,
    );
    assert(
      /\bhasPermission\s*\(\s*session\s*,\s*['"]commission['"]\s*\)/.test(decls[1]),
      `W-4 · F3b · moneyVisible (2) = await hasPermission(session, 'commission'), got: ${JSON.stringify(decls[1])}`,
    );
  }
}

// ═══ W-5 · F1 ÂM · showMoney không dùng hasWsRole('LEADER') ══════════════
{
  const src = readFileSync(OFFERS_LIST_PATH, 'utf8');
  const decls = extractVarDecl(src, 'showMoney');
  const violators = decls.filter((d) => /\bhasWsRole\s*\(\s*session\s*,\s*['"]LEADER['"]\s*\)/.test(d));
  assert(violators.length === 0, `W-5 · F1 ÂM · showMoney KHÔNG dùng hasWsRole(session,'LEADER'), violators=${JSON.stringify(violators)}`);
}

// ═══ W-6 · F2 ÂM · moneyVisible không dùng `role !== 'STAFF'` ═════════════
{
  const src = readFileSync(DASH_FETCH_PATH, 'utf8');
  const decls = extractVarDecl(src, 'moneyVisible');
  const violators = decls.filter((d) => /\brole\s*!==\s*['"]STAFF['"]/.test(d));
  assert(violators.length === 0, `W-6 · F2 ÂM · moneyVisible KHÔNG dùng \`role !== 'STAFF'\`, violators=${JSON.stringify(violators)}`);
  // Verify pattern `role !== 'STAFF'` VẪN tồn tại ở dashboard (L402 mask email
  // inverse D17) — chống XANH RỖNG: regex trên có tìm ra được nếu tồn tại.
  const noComments = stripComments(src);
  assert(
    /\brole\s*!==\s*['"]STAFF['"]/.test(noComments),
    'W-6b · chống XANH RỖNG · dashboard VẪN có pattern `role !== \'STAFF\'` chỗ khác (L~402 mask email D17) ⇒ regex hoạt động',
  );
}

// ═══ W-7 · F3 ÂM · moneyVisible × 2 không dùng `role !== 'STAFF'` ══════════
{
  const src = readFileSync(COCKPIT_FETCH_PATH, 'utf8');
  const decls = extractVarDecl(src, 'moneyVisible');
  const violators = decls.filter((d) => /\brole\s*!==\s*['"]STAFF['"]/.test(d));
  assert(violators.length === 0, `W-7 · F3 ÂM · moneyVisible KHÔNG dùng \`role !== 'STAFF'\` (2 chỗ), violators=${JSON.stringify(violators)}`);
}

// ═══ W-8·W-9·W-10 · VẾ 2 · signature β3-a giữ nguyên ═════════════════════
{
  // Helper — signature `maskFields<T extends Record<string, unknown>>(row: T, fields: readonly string[], visible: boolean): T`
  const helperSrc = readFileSync(HELPER_PATH, 'utf8');
  assert(
    /export\s+function\s+maskFields\s*<[^(]*T[^(]*>\s*\(\s*row\s*:[^,]+,\s*fields\s*:[^,]+,\s*visible\s*:[^)]+\)\s*:\s*T\s*\{/.test(helperSrc),
    'W-8 · VẾ 2 · maskFields(row, fields, visible) β3-a signature GIỮ',
  );

  // offers/mask.ts — maskOfferForMember(row, showMoney)
  const offersMaskSrc = readFileSync(OFFERS_MASK_PATH, 'utf8');
  assert(
    /export\s+function\s+maskOfferForMember\s*<[^(]*T[^(]*>\s*\(\s*row\s*:[^,]+,\s*showMoney\s*:[^)]+\)\s*:\s*T\s*\{/.test(offersMaskSrc),
    'W-9 · VẾ 2 · maskOfferForMember(row, showMoney) β3-a signature GIỮ',
  );

  // cockpit/mask.ts — maskMoneyRow(row, moneyVisible)
  const cockpitMaskSrc = readFileSync(COCKPIT_MASK_PATH, 'utf8');
  assert(
    /export\s+function\s+maskMoneyRow\s*<[^(]*T[^(]*>\s*\(\s*row\s*:[^,]+,\s*moneyVisible\s*:[^)]+\)\s*:\s*T\s*\{/.test(cockpitMaskSrc),
    'W-10 · VẾ 2 · maskMoneyRow(row, moneyVisible) β3-a signature GIỮ',
  );
}

// ═══ W-11 · Import hasPermission từ permissions/server (CỬA 1 · D171) ═══
{
  const importRe = /import\s*\{\s*(?:[^}]*,\s*)?hasPermission(?:\s*,[^}]*)?\s*\}\s*from\s*['"](?:@\/lib\/permissions\/server|\.\.\/permissions\/server)['"]/;
  for (const [label, path] of [
    ['F1', OFFERS_LIST_PATH],
    ['F2', DASH_FETCH_PATH],
    ['F3', COCKPIT_FETCH_PATH],
  ]) {
    const src = readFileSync(path, 'utf8');
    assert(
      importRe.test(src),
      `W-11 · ${label} · import { hasPermission } từ @/lib/permissions/server hoặc ../permissions/server`,
    );
  }
}

console.log(`\n▶ kt/§K6-β3-b · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
