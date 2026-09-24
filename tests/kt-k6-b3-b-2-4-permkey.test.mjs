// §K6-β3-b-2 · Wire 4 permKey vào bề mặt · SOURCE-TRUTH GUARD (2026-08-24)
//
// D225 · D226 · D206 · D183 · D062 · D202 · D175 · D187 — cook 4 permKey
// (totalBonus · expense · fund · perCid) và unblock D206 (LEADER auto-pass
// XOÁ khỏi roleBasedFilter).
//
// Đọc SOURCE thật bằng readFileSync + stripComments (feedback_test_guard_reads_source
// · [[second-copy-always-drifts]] · E13 khuôn). CẤM import module runtime — vì
// scope guard = kiểm tra HÌNH DẠNG SOURCE, không hành vi runtime.
//
// 4 vế × 4 permKey + landmine cache + landmine "hidden tab" + chống xanh-rỗng.
// Nghiệm thu ĐỎ + XANH: 13 đột biến ⓐ-ⓜ (§DoD 8).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC  = join(ROOT, 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

// Bỏ block/line comment — guard neo bất biến hành vi (D172 · E18), không neo
// docstring. Khuôn giống hf-bonus-surface.test.mjs (cùng cụm luật).
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

function readSrc(rel) {
  return stripComments(readFileSync(join(SRC, rel), 'utf8'));
}

// ═════════════════════════════════════════════════════════════════════════
// V1a · totalBonus gate ở cockpit + leaderboard
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (V1a) totalBonus gate · cockpit + leaderboard');
{
  const cockpitFetch = readSrc('lib/cockpit/fetch-data.ts');
  assert(
    /totalBonusVisible\s*=\s*await\s+hasPermission\s*\(\s*session\s*,\s*['"]totalBonus['"]\s*\)/.test(cockpitFetch),
    `(V1a-1) cockpit/fetch-data.ts có totalBonusVisible = await hasPermission(session,'totalBonus') — đột biến ⓐ (xoá gate) ĐỎ`,
  );
  // §HF-3 (28/08) · aggregateAccounts DỜI sang sidecar `.mjs` (P1-(c)-REV
  // lối α). Đọc source THẬT ở nhà mới; ternary `gates.totalBonusVisible ? …
  // : null` nay khai trong `cockpit/aggregate-accounts.mjs`.
  const aggregateSrc = readSrc('lib/cockpit/aggregate-accounts.mjs');
  assert(
    /totalBonusUsd\s*:\s*gates\.totalBonusVisible\s*\?\s*[^:]+?:\s*null/.test(aggregateSrc),
    `(V1a-2) aggregate-accounts.mjs return totalBonusUsd = ternary null (D226 gate) — đột biến ⓐ (bind trực tiếp derived.totalBonusUsd) ĐỎ`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// V1b · totalBonus cache · cockpit c3→c4 + segment tb
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (V1b) cockpit cache · version c4 + segment tb<0/1>');
{
  const cockpitFetch = readSrc('lib/cockpit/fetch-data.ts');
  // buildCacheKey chứa version literal 'c4' (bump từ 'c3')
  assert(
    /return\s*\[[\s\S]*?['"]c4['"][\s\S]*?\]/.test(cockpitFetch),
    `(V1b-1) buildCacheKey cockpit có version literal 'c4' — đột biến ⓑ (giữ 'c3') ĐỎ`,
  );
  assert(
    /`tb\$\{ctx\.totalBonusVisible\s*\?\s*1\s*:\s*0\}`/.test(cockpitFetch),
    `(V1b-2) buildCacheKey chứa segment tb\${...} — đột biến ⓑ' (xoá segment) ĐỎ`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// V1c · leaderboard totalBonus gate ở entry point
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (V1c) leaderboard totalBonus gate · fetchLeaderboard entry point');
{
  const lb = readSrc('lib/team/leaderboard.ts');
  assert(
    /hasPermission\s*\(\s*session\s*,\s*['"]totalBonus['"]\s*\)/.test(lb),
    `(V1c-1) team/leaderboard.ts có hasPermission(session,'totalBonus') — đột biến ⓒ (xoá gate) ĐỎ`,
  );
  assert(
    /totalBonusUsd\s*:\s*totalBonusVisible\s*\?\s*bonusFromAmounts\s*\([^)]+\)\s*:\s*null/.test(lb),
    `(V1c-2) leaderboard row totalBonusUsd = ternary bonusFromAmounts / null — đột biến ⓒ (bind trực tiếp bonusFromAmounts) ĐỎ`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// V2a · expense gate ≥4 hit — 4 embed (FIX-1 · analytics-hub/expense)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (V2a) expense gate · ≥4 embed (dashboard + /expenses + /treasury/fund + /analytics-hub/expense)');
{
  const rePermExpense = /hasPermission\s*\(\s*session\s*,\s*['"]expense['"]\s*\)/;
  const files = [
    'lib/dashboard/fetch-data.ts',
    'app/(dash)/expenses/page.tsx',
    'app/(dash)/treasury/fund/page.tsx',
    'app/(dash)/analytics-hub/expense/page.tsx',
  ];
  let hit = 0;
  for (const f of files) {
    const src = readSrc(f);
    if (rePermExpense.test(src)) hit++;
  }
  assert(
    hit >= 4,
    `(V2a) 4 embed đều có hasPermission(session,'expense') — thực đo ${hit}/4 — đột biến ⓓ (xoá gate ở 1/4 embed) ĐỎ`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// V2a-4 · FIX-1 · analytics-hub/expense · notFound() thay fallback empty
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (V2a-4) analytics-hub/expense · notFound() khi payload.w13_expense === null');
{
  const ah = readSrc('app/(dash)/analytics-hub/expense/page.tsx');
  // Block 3 (D465/D471): the permKey-revoked fallback flipped from opaque notFound()
  // to an honest 403 <Forbidden/> render. Regex neo `payload.w13_expense === null` VÀ
  // `return <Forbidden` cùng block. CẤM fallback `?? {…}`.
  const NULL_FORBIDDEN_BLOCK = /if\s*\(\s*payload\.w13_expense\s*===\s*null\s*\)\s*\{[\s\S]{0,500}?return <Forbidden\b[\s\S]{0,200}?\}/;
  assert(
    NULL_FORBIDDEN_BLOCK.test(ah),
    `(V2a-4) analytics-hub/expense bọc if(payload.w13_expense === null) { … return <Forbidden/> … } (Block 3 · D465/D471 · was notFound) — đột biến ⓝ (khôi phục fallback) ĐỎ`,
  );
  // Bổ sung: KHÔNG còn fallback `?? { totalUsd: 0` (D226 opaque, không empty)
  assert(
    !/w13_expense\s*\?\?\s*\{[\s\S]{0,80}?totalUsd\s*:\s*0/.test(ah),
    `(V2a-4b) analytics-hub/expense KHÔNG còn fallback empty ?? { totalUsd: 0, ...}`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// V2b · expense cache · dashboard c7→c8 + segment ex
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (V2b) dashboard cache · version c8 + segment ex<0/1>');
{
  const dash = readSrc('lib/dashboard/fetch-data.ts');
  assert(
    /return\s*\[[\s\S]*?['"]c8['"][\s\S]*?\]/.test(dash),
    `(V2b-1) buildCacheKey dashboard có version literal 'c8' — đột biến ⓔ (giữ 'c7') ĐỎ`,
  );
  assert(
    /`ex\$\{ctx\.expenseVisible\s*\?\s*1\s*:\s*0\}`/.test(dash),
    `(V2b-2) buildCacheKey dashboard chứa segment ex\${...} — đột biến ⓔ' (xoá segment) ĐỎ`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// V2c · ExpenseLedger thuần — KHÔNG import hasPermission
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (V2c) ExpenseLedger.tsx thuần · KHÔNG import hasPermission (D226 GUARD)');
{
  const raw = readFileSync(join(SRC, 'components/treasury/ledger/ExpenseLedger.tsx'), 'utf8');
  // Neo ở SOURCE RAW (không strip) — dòng import ở đầu file, guard bắt kể cả
  // trong ngoặc/space linh hoạt. hasPermission KHÔNG được xuất hiện làm identifier.
  assert(
    !/\bhasPermission\b/.test(raw),
    `(V2c) ExpenseLedger.tsx KHÔNG chứa identifier hasPermission — đột biến ⓕ (import hasPermission) ĐỎ`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// V2d · HIDDEN TAB — tab Chi phí bọc {expenseVisible && ...} trong FundWorkspace
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (V2d) FundWorkspace.tsx · tab Chi phí HIDDEN khi !expenseVisible (D226)');
{
  const fw = readSrc('app/(dash)/treasury/fund/FundWorkspace.tsx');
  // Regex neo cả `expenseVisible &&` VÀ `setFlowTab('expense')` trên cùng block.
  // Block dài, dùng flag `s` (dotall) để `.` match newline.
  const HIDDEN_TAB_BLOCK = /\{\s*expenseVisible\s*&&[\s\S]{0,2000}?setFlowTab\s*\(\s*['"]expense['"]\s*\)[\s\S]{0,1000}?\}/;
  assert(
    HIDDEN_TAB_BLOCK.test(fw),
    `(V2d) FundWorkspace bọc {expenseVisible && (…setFlowTab('expense')…)} cùng block — đột biến ⓖ (bỏ điều kiện expenseVisible &&) ĐỎ`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// V3 · fund OR-gate · /treasury/fund/ page
// (kt-k1 · RULE-3 · page KHÔNG khai lại hasAtLeast — dùng thẳng `allowed`
//  từ evaluateWsRole làm `roleAllowed`, OR với hasPermission('fund'))
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (V3) fund OR-gate · roleAllowed(evaluateWsRole) || hasPermission(session,fund)');
{
  const fp = readSrc('app/(dash)/treasury/fund/page.tsx');
  // Page phải dùng evaluateWsRole('LEADER_MIN') qua building block
  // (RULE-3 · kt-k1 CẤM tự khai hasAtLeast trong page).
  assert(
    /evaluateWsRole\s*\(\s*session\s*,\s*LEADER_MIN\s*\)/.test(fp),
    `(V3-1) fund page dùng evaluateWsRole(session, LEADER_MIN) — không tự khai hasAtLeast (RULE-3)`,
  );
  assert(
    /hasPermission\s*\(\s*session\s*,\s*['"]fund['"]\s*\)/.test(fp),
    `(V3-2) fund page có hasPermission(session,'fund')`,
  );
  // Nối bằng `||` (OR), không `&&` — neo cụm `roleAllowed || fundVisible`
  // trên biểu thức allowed.
  assert(
    /roleAllowed\s*\|\|\s*fundVisible/.test(fp),
    `(V3-3) fund page nối role + perm bằng OR (roleAllowed || fundVisible) — đột biến ⓗ (thay || bằng &&) ĐỎ`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// V4a · perCid CƠ SỞ · access.ts::roleBasedFilter
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (V4a) access.ts::roleBasedFilter · perCid gate CƠ SỞ (đứng TRƯỚC getEffectiveRole)');
{
  const acc = readSrc('lib/access.ts');
  // Trích phần thân roleBasedFilter — từ `function roleBasedFilter` đến dấu
  // đóng `\n}` tiếp theo (đủ cho hàm ~20 dòng thân).
  const bodyMatch = /async\s+function\s+roleBasedFilter[\s\S]*?\n\}/.exec(acc);
  assert(bodyMatch != null, `(V4a-0) tìm được thân roleBasedFilter`);
  const body = bodyMatch ? bodyMatch[0] : '';

  assert(
    /hasPermission\s*\(\s*session\s*,\s*['"]perCid['"]\s*\)/.test(body),
    `(V4a-1) roleBasedFilter có hasPermission(session,'perCid') — đột biến ⓘ (xoá gate) ĐỎ`,
  );

  // Fail-safe { id: { equals: -1 } } khi !perCid.
  assert(
    /!\s*hasPerCid[\s\S]{0,80}\{\s*id\s*:\s*\{\s*equals\s*:\s*-1\s*\}\s*\}/.test(body),
    `(V4a-2) !perCid ⇒ return { id: { equals: -1 } }`,
  );

  // 🟥 THỨ TỰ: hasPermission('perCid') PHẢI đứng TRƯỚC getEffectiveRole.
  // Neo bằng vị trí ký tự (index).
  const idxPerCid  = body.search(/hasPermission\s*\(\s*session\s*,\s*['"]perCid['"]\s*\)/);
  const idxEffRole = body.search(/getEffectiveRole\s*\(\s*session\s*\)/);
  assert(
    idxPerCid > 0 && idxEffRole > 0 && idxPerCid < idxEffRole,
    `(V4a-3) hasPermission('perCid') đứng TRƯỚC getEffectiveRole (perCid=${idxPerCid} < effRole=${idxEffRole}) — đột biến ⓘ (đảo thứ tự) ĐỎ`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// V4b · D206 · XOÁ nhánh LEADER auto-pass
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (V4b) access.ts::roleBasedFilter · KHÔNG có LEADER auto-pass (D206 · XOÁ)');
{
  const acc = readSrc('lib/access.ts');
  const bodyMatch = /async\s+function\s+roleBasedFilter[\s\S]*?\n\}/.exec(acc);
  const body = bodyMatch ? bodyMatch[0] : '';

  // Regex bắt câu return sớm: `if ( wsRole && hasAtLeast( wsRole , 'LEADER' ) ) return {}`.
  const LEADER_AUTO_PASS = /if\s*\(\s*wsRole\s*&&\s*hasAtLeast\s*\(\s*wsRole\s*,\s*['"]LEADER['"]\s*\)\s*\)\s*return\s*\{\s*\}/;
  assert(
    !LEADER_AUTO_PASS.test(body),
    `(V4b) roleBasedFilter KHÔNG chứa dòng LEADER auto-pass — đột biến ⓙ (thêm lại dòng) ĐỎ`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// V4c · D464 (Block 2a): SYSTEM bypass ĐÃ XOÁ khỏi roleBasedFilter
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (V4c) access.ts::roleBasedFilter · SYSTEM bypass ĐÃ XOÁ (D464)');
{
  const acc = readSrc('lib/access.ts');
  const bodyMatch = /async\s+function\s+roleBasedFilter[\s\S]*?\n\}/.exec(acc);
  assert(bodyMatch != null, `(V4c-0) tìm được thân roleBasedFilter`);
  // D464: elevated bị role-gate như mọi người (perCid/canViewTeam), AND với
  // own-ws workspaceScopeFilter ⇒ không nới sight. Thêm lại bypass = đột biến ĐỎ.
  assert(
    !/if\s*\(\s*session\.isElevated\s*\)\s*return\s*\{\s*\}/.test(bodyMatch[0]),
    '(V4c) roleBasedFilter KHÔNG còn `if (session.isElevated) return {}` — thêm lại SYSTEM bypass ĐỎ (D464)',
  );
}

// ═════════════════════════════════════════════════════════════════════════
// V6 · TYPE/SHAPE + WIRE-UP đối chiếu — assertion phụ trợ củng cố 4 vế trên
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (V6) TYPE + WIRE-UP · củng cố hình dạng hợp đồng');
{
  // (V6-1) cockpit Ctx khai totalBonusVisible: boolean
  const cockpitFetch = readSrc('lib/cockpit/fetch-data.ts');
  assert(
    /totalBonusVisible\s*:\s*boolean/.test(cockpitFetch),
    `(V6-1) cockpit Ctx có totalBonusVisible: boolean`,
  );

  // (V6-2) cockpit types.ts CockpitMoneyRow.totalBonusUsd nullable
  const cockpitTypes = readSrc('lib/cockpit/types.ts');
  assert(
    /totalBonusUsd\s*:\s*number\s*\|\s*null/.test(cockpitTypes),
    `(V6-2) cockpit types.ts CockpitMoneyRow.totalBonusUsd: number | null`,
  );

  // (V6-3) leaderboard LeaderboardRow.totalBonusUsd nullable
  const lb = readSrc('lib/team/leaderboard.ts');
  assert(
    /totalBonusUsd\s*:\s*number\s*\|\s*null/.test(lb),
    `(V6-3) team/leaderboard.ts LeaderboardRow.totalBonusUsd: number | null`,
  );

  // (V6-4) leaderboard import hasPermission từ permissions/server
  assert(
    /import\s*\{\s*hasPermission\s*\}\s*from\s*['"]@\/lib\/permissions\/server['"]/.test(lb),
    `(V6-4) leaderboard import hasPermission từ '@/lib/permissions/server'`,
  );

  // (V6-5) fetchLeaderboard signature nhận session trước wsId
  assert(
    /export\s+async\s+function\s+fetchLeaderboard\s*\(\s*[\s\S]*?session\s*:\s*Session[\s\S]*?wsId\s*:\s*number/.test(lb),
    `(V6-5) fetchLeaderboard(session, wsId, period) — session là tham số ĐẦU`,
  );

  // (V6-6) leaderboard page.tsx truyền session vào fetchLeaderboard
  const lbPage = readSrc('app/(dash)/employees/leaderboard/page.tsx');
  assert(
    /fetchLeaderboard\s*\(\s*session\s*,\s*ws\s*,\s*period\s*\)/.test(lbPage),
    `(V6-6) leaderboard page.tsx gọi fetchLeaderboard(session, ws, period)`,
  );

  // (V6-7) LeaderboardTable dùng fmtUsdNullable cho totalBonusUsd
  const lbTable = readSrc('app/(dash)/employees/leaderboard/_components/LeaderboardTable.tsx');
  assert(
    /fmtUsdNullable\s*\(\s*r\.totalBonusUsd\s*\)/.test(lbTable),
    `(V6-7) LeaderboardTable render fmtUsdNullable(r.totalBonusUsd) (null → '—')`,
  );

  // (V6-8) dashboard types.ts w13_expense nullable
  const dashTypes = readSrc('lib/dashboard/types.ts');
  assert(
    /w13_expense\s*:\s*ExpenseBlock\s*\|\s*null/.test(dashTypes),
    `(V6-8) dashboard types.ts DashboardV1Payload.w13_expense: ExpenseBlock | null`,
  );

  // (V6-9) dashboard fetch-data payload trả w13_expense ternary
  const dashFetch = readSrc('lib/dashboard/fetch-data.ts');
  assert(
    /w13_expense\s*:\s*ctx\.expenseVisible\s*\?[\s\S]{0,400}?:\s*null/.test(dashFetch),
    `(V6-9) dashboard payload w13_expense = ctx.expenseVisible ? {…} : null`,
  );

  // (V6-10) ExpenseChipsW13 nhận ExpenseBlock | null + return null khi !expense
  const expChip = readSrc('app/(dash)/dashboard/widgets/ExpenseChipsW13.tsx');
  assert(
    /expense\s*:\s*ExpenseBlock\s*\|\s*null/.test(expChip),
    `(V6-10a) ExpenseChipsW13 nhận prop expense: ExpenseBlock | null`,
  );
  assert(
    /if\s*\(\s*!expense\s*\)\s*return\s+null/.test(expChip),
    `(V6-10b) ExpenseChipsW13 if (!expense) return null (D226 hidden panel)`,
  );

  // (V6-11) FundWorkspace Props có expenseVisible: boolean
  const fw = readSrc('app/(dash)/treasury/fund/FundWorkspace.tsx');
  assert(
    /expenseVisible\s*:\s*boolean/.test(fw),
    `(V6-11) FundWorkspace Props có expenseVisible: boolean`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Chống xanh-rỗng · SÀN pass ≥ 30 (không TRẦN — thêm assertion sau vẫn hợp lệ)
// ═════════════════════════════════════════════════════════════════════════
console.log(`\n▪ SUMMARY · ${pass} pass · ${fail} fail`);
if (pass < 30 && fail === 0) {
  console.log(`  ✗ (SÀN) ≥30 assertion mới đủ độ phủ — đo được ${pass}`);
  process.exitCode = 1;
}
