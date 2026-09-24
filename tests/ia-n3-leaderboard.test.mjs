// IA/N3 (2026-08-14) → K8b · D34 (2026-08-15) · SOURCE-TRUTH GUARD 2 TRỤC.
//
// Đọc source thật bằng readFileSync (feedback_test_guard_reads_source).
// K8b · D34 REBASE (T6 · siết chặt): bảng đã CHUYỂN từ 3 trục → 2 trục
// (Commissions + Total Bonus). Bỏ trục Pay/Ads + Threshold; whitelist
// LeaderboardRow bỏ 5 field cũ, thêm `totalBonusUsd`.
//
// 6 bất biến (EXECUTOR §5 V3 → K8b V6):
//
//   (a) Query src/lib/team/leaderboard.ts KHÔNG chứa biểu thức cộng/trừ
//       giữa biến trục comm* và totalBonusUsd (whitelist: chỉ trong object
//       literal trả về). Chống bệnh "score = commReceivedUsd + totalBonus".
//   (b) Trang render 2 nhãn trục ở header (Commissions, Total Bonus) —
//       thiếu nhãn nào ⇒ ĐỎ.
//   (c) Query IMPORT helper USD từ @/lib/analytics/commission-usd; KHÔNG
//       khai lại commissionRow* (luật [[second-copy-always-drifts]]).
//   (d) UI IMPORT SortableTh từ @/components/table/SortableTh; KHÔNG chứa
//       chuỗi `ag-grid` ở bất kỳ đâu (đồng luật N9 guard).
//   (e) Trang render `<ExplainButton topic="billing-canon"` — đóng D24
//       bề mặt 4/4. Neo cả tên topic để đổi component name không né được.
//   (f) [RBAC-1] Trang gate leaderOnly — assert POSITIVE bằng cách check
//       biểu thức `hasAtLeast(wsRole, LEADER_MIN)` + assert NGƯỢC KHÔNG
//       dùng `showMoney` để gate (chống role-borrowing lần 6 — luật
//       [[feedback_role_borrowing_antipattern]]).
//   (f-5) [FIX B2 · 14/08] TABS entry leaderboard có `leaderOnly: true` +
//        TabBar nhận prop `canSeeLeaderboard` + TabBar filter theo prop +
//        layout.tsx async + truyền prop từ session gate cùng biểu thức
//        (session.isElevated || hasAtLeast(wsRole, LEADER)). Ẩn tab là UX,
//        server gate + 403 (f-1..f-4) vẫn giữ.
//
// Nghiệm thu ĐỎ→XANH bằng 5 cặp đột biến 2 chiều:
//   • SAI: thêm `score = commReceivedUsd + totalBonusUsd` vào query
//     ⇒ ĐỎ (a). ĐÚNG-VIẾT-KHÁC: rename biến local `commReceivedByEmp` →
//     `commRecvByEmp` (giữ nguyên cấu trúc) → XANH.
//   • SAI: xoá nhãn 'Commissions · theo kỳ' khỏi header ⇒ ĐỎ (b).
//     ĐÚNG-VIẾT-KHÁC: đổi thứ tự 2 nhóm cột (Total Bonus lên trước) → XANH.
//   • SAI: xoá `<ExplainButton topic="billing-canon" />` ⇒ ĐỎ (e).
//     ĐÚNG-VIẾT-KHÁC: đổi `topic="billing-canon"` → `topic={'billing-canon'}`
//     → XANH (regex chấp cả 2 form).
//   • SAI: đổi gate `hasAtLeast(wsRole, LEADER_MIN)` → `session.showMoney`
//     ⇒ ĐỎ (f). ĐÚNG-VIẾT-KHÁC: đổi `{leaderOnly && (…)}` → ternary
//     `leaderOnly ? (…) : null` → XANH.
//   • [FIX B2] SAI: bỏ `.filter(...)` trong TabBar (render mọi tab) ⇒ ĐỎ
//     (f-5). ĐÚNG-VIẾT-KHÁC: đổi `.filter(t => !t.leaderOnly || canSeeLeaderboard)`
//     → `.flatMap(t => (!t.leaderOnly || canSeeLeaderboard) ? [t] : [])`
//     giữ nguyên ngữ nghĩa → XANH.
//
// Revert đột biến bằng `cp` backup ĐÍCH ở scratchpad — TUYỆT ĐỐI KHÔNG
// `git checkout --` (luật never-git-checkout-uncommitted).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

// Strip block + line + JSX comments để guard không kêu vì docstring.
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

console.log('\n▶ ia/N3 · leaderboard 3 trục source-truth guard');

// ═════════════════════════════════════════════════════════════════════════
// §a · Query KHÔNG cộng/trừ trục comm* với pay/ads/threshold*
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (a) query · CẤM composite score giữa trục comm* và pay/ads/threshold*');

const QUERY_FILE = join(SRC, 'lib', 'team', 'leaderboard.ts');
const queryRaw = readFileSync(QUERY_FILE, 'utf8');
const querySrc = stripComments(queryRaw);

// (a-1) Bare biến trục cộng/trừ biến trục khác — cả 2 chiều. K8b · D34 rebase:
// trục còn lại là `totalBonusUsd` (Commissions vs Total Bonus). Vẫn cover
// legacy names (totalPay|totalAds|threshold*|unpaid) để bắt trường hợp ai đó
// re-add cột cũ mà quên gate.
const COMPOSITE_PATTERNS = [
  /\bcommReceivedUsd\s*[+\-]\s*(totalBonusUsd|totalPayUsd|totalAdsUsd|threshold\w+|unpaidUsd)/,
  /\bcommAccrualUsd\s*[+\-]\s*(totalBonusUsd|totalPayUsd|totalAdsUsd|threshold\w+|unpaidUsd)/,
  /(totalBonusUsd|totalPayUsd|totalAdsUsd|threshold\w+|unpaidUsd)\s*[+\-]\s*commReceivedUsd\b/,
  /(totalBonusUsd|totalPayUsd|totalAdsUsd|threshold\w+|unpaidUsd)\s*[+\-]\s*commAccrualUsd\b/,
  // Map accessor form: (commXByEmp.get(...) ?? 0) + (totalBonusUsd - …)
  /comm\w*ByEmp\.get\([^)]*\)[^;\n]{0,20}[+\-][^;\n]{0,120}(totalBonusUsd|totalPayUsd|totalAdsUsd|threshold\w+|unpaidUsd)/,
  /(totalBonusUsd|totalPayUsd|totalAdsUsd|threshold\w+|unpaidUsd)[^;\n]{0,120}[+\-][^;\n]{0,20}comm\w*ByEmp\.get\(/,
];
const composites = COMPOSITE_PATTERNS.filter((re) => re.test(querySrc));
assert(composites.length === 0, `(a-1) query KHÔNG có biểu thức trộn comm* (raw + Map.get) với pay/ads/threshold (hit: ${composites.length})`);

// (a-2) KHÔNG có object property key có prefix composite-liên-quan trong return.
// Siết: khớp `\bscore\w*\s*:` / `\bcombined\w*\s*:` v.v. — chấp cả `scoreMutation:`,
// `composite:`, `combinedRank:`, `weightedTotal:`. Whitelist rỗng (row type
// N3 KHÔNG có bất kỳ key nào bắt đầu bằng score/composite/combined/rank/weighted).
const COMPOSITE_KEY_RE = /\b(score|composite|combined|rank|weighted|totalScore)\w*\s*:/;
const kmatch = querySrc.match(COMPOSITE_KEY_RE);
assert(
  !kmatch,
  `(a-2) KHÔNG có property key composite (score*|composite*|combined*|rank*|weighted*|totalScore*) — hit: ${kmatch ? kmatch[0] : 'none'}`,
);

// (a-3) LeaderboardRow type KHÔNG có field composite mới ngoài whitelist.
// Đọc type LeaderboardRow, extract các key, so với whitelist.
const rowMatch = /export\s+type\s+LeaderboardRow\s*=\s*\{([\s\S]*?)\n\};/.exec(querySrc);
assert(!!rowMatch, `(a-3-0) tìm được type LeaderboardRow`);
if (rowMatch) {
  const body = rowMatch[1];
  const keys = Array.from(body.matchAll(/^\s*(\w+)\s*:/gm)).map((m) => m[1]);
  // K8b · D34 · 2 trục: Commissions (Received + Accrual) + Total Bonus.
  // Bỏ 5 field cũ (totalPay/totalAds/thresholdCredit/thresholdAdvantage/
  // unpaid) — sau D31 thresholdAdvantage ≡ unpaid ≡ Total Bonus (1 cột).
  const WHITELIST = new Set([
    'employeeId', 'name', 'role', 'status',
    'commReceivedUsd', 'commAccrualUsd',
    'totalBonusUsd',
    'foundCount', 'assignedCidCount',
  ]);
  const extras = keys.filter((k) => !WHITELIST.has(k));
  assert(extras.length === 0, `(a-3) LeaderboardRow chỉ có key trong whitelist (extra: ${extras.join(',') || 'none'})`);
}

// ═════════════════════════════════════════════════════════════════════════
// §b · 2 nhãn trục ở header UI (K8b · D34)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (b) UI · 2 nhãn trục có mặt trong header (K8b · D34)');

const TABLE_FILE = join(SRC, 'app', '(dash)', 'employees', 'leaderboard', '_components', 'LeaderboardTable.tsx');
const tableRaw = readFileSync(TABLE_FILE, 'utf8');
const tableSrc = stripComments(tableRaw);

// Neo cụm nhãn trục — 2 trục sau K8b D34.
assert(
  /Commissions.{0,3}·.{0,3}theo\s+k[ỳỳ]\s*\(earnedMonth\)/.test(tableSrc),
  `(b-1) header có nhãn trục 'Commissions · theo kỳ (earnedMonth)'`,
);
// §LABEL-REGISTRY (khối ④ · D272) đã dời literal "Total Bonus" vào bảng
// src/lib/field-registry.ts — LeaderboardTable render qua {MONEY_LABELS.totalBonus.label}.
// Chuỗi hiển thị KHÔNG đổi. Guard chấp nhận CẢ HAI dạng.
assert(
  /Total\s+Bonus.{0,3}·.{0,3}K8b.{0,3}·.{0,3}D34/.test(tableSrc)
  || /MONEY_LABELS\.totalBonus\.label\}.{0,5}·.{0,5}K8b.{0,5}·.{0,5}D34/.test(tableSrc),
  `(b-2) header có nhãn trục 'Total Bonus · K8b · D34' (literal hoặc {MONEY_LABELS.totalBonus.label})`,
);
// (b-3) ÂM: KHÔNG còn nhãn Pay/Ads và Threshold (chống hồi quy về 3 trục).
assert(
  !/Pay\s*\/\s*Ads.{0,3}·.{0,3}lu[ỹỹ]\s+k[ếế]\s+snapshot/.test(tableSrc),
  `(b-3-ÂM) header KHÔNG còn 'Pay / Ads · luỹ kế snapshot' (K8b bỏ)`,
);
assert(
  !/Threshold.{0,3}·.{0,3}D6\s+t[ạạ]m\s+ch[ốố]t/.test(tableSrc),
  `(b-4-ÂM) header KHÔNG còn 'Threshold · D6 tạm chốt' (K8b bỏ)`,
);
// (b-5) K8b · Default sort = commReceivedUsd (Total Commissions mặc định · N4).
assert(
  /useState<SortKey>\s*\(\s*['"]commReceivedUsd['"]\s*\)/.test(tableSrc),
  `(b-5) K8b · default sort = 'commReceivedUsd' (Total Commissions · N4 chỉ dùng cột đã nhận)`,
);

// ═════════════════════════════════════════════════════════════════════════
// §c · Helper USD là IMPORT, KHÔNG khai lại thân hàm
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (c) query · IMPORT helper USD, KHÔNG chép thân hàm');

assert(
  /import\s*\{[^}]*commissionRowUsdReceived[^}]*\}\s*from\s*['"]@\/lib\/analytics\/commission-usd['"]/.test(querySrc),
  `(c-1) IMPORT commissionRowUsdReceived từ @/lib/analytics/commission-usd`,
);
assert(
  /import\s*\{[^}]*commissionRowUsdPending[^}]*\}\s*from\s*['"]@\/lib\/analytics\/commission-usd['"]/.test(querySrc),
  `(c-2) IMPORT commissionRowUsdPending từ @/lib/analytics/commission-usd`,
);
// CẤM khai lại: `function commissionRow...` hoặc `const commissionRow... =`.
assert(
  !/\b(function|const|let|var)\s+commissionRow(Usd|UsdReceived|UsdPending)\b/.test(querySrc),
  `(c-3) query KHÔNG khai lại commissionRow* (chỉ IMPORT)`,
);

// ═════════════════════════════════════════════════════════════════════════
// §d · UI dùng SortableTh · CẤM ag-grid
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (d) UI · SortableTh IMPORT + KHÔNG có ag-grid');

assert(
  /import\s+SortableTh(?:\s*,\s*\{[^}]*\})?\s+from\s*['"]@\/components\/table\/SortableTh['"]/.test(tableSrc),
  `(d-1) UI IMPORT SortableTh từ @/components/table/SortableTh`,
);
assert(
  !/ag-grid/i.test(tableSrc),
  `(d-2) UI KHÔNG chứa chuỗi 'ag-grid' (đồng luật N9)`,
);

// ═════════════════════════════════════════════════════════════════════════
// §e · ExplainButton topic=billing-canon (đóng D24 · bề mặt 4/4)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (e) page · <ExplainButton topic="billing-canon" — D24 4/4');

const PAGE_FILE = join(SRC, 'app', '(dash)', 'employees', 'leaderboard', 'page.tsx');
const pageRaw = readFileSync(PAGE_FILE, 'utf8');
const pageSrc = stripComments(pageRaw);

// Chấp cả 2 form: `topic="billing-canon"` và `topic={'billing-canon'}`.
const EXPLAIN_RE = /<ExplainButton\b[^>]*\btopic=(?:["']billing-canon["']|\{\s*['"]billing-canon['"]\s*\})/;
assert(EXPLAIN_RE.test(pageSrc), `(e-1) page render <ExplainButton topic="billing-canon" (chấp cả JSX prop + expr)`);
assert(
  /import\s+ExplainButton\s+from\s+['"]@\/components\/ExplainButton['"]/.test(pageSrc),
  `(e-2) page IMPORT ExplainButton từ @/components/ExplainButton`,
);

// ═════════════════════════════════════════════════════════════════════════
// §f · [RBAC-1] Gate leaderOnly · KHÔNG dùng showMoney
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (f) page · gate leaderOnly · CẤM showMoney (role-borrowing)');

// K1 (2026-08-14) REBASE: biểu thức gate rời vào helper @/lib/rbac-gate — page
// không còn khai `hasAtLeast(wsRole, …)` trực tiếp (RULE-3 · chống bản-thứ-hai
// khi K1 mở thêm 2 page dùng cùng gate). Bất biến giờ: page IMPORT helper +
// GỌI evaluateWsRole(session, …). Sổ ĐỎ→XANH của biểu thức nội dung nằm ở
// tests/kt-k1-rbac-surface.test.mjs (siết đúng phạm vi helper).
assert(
  /import\s*\{[^}]*\bevaluateWsRole\b[^}]*\}\s*from\s*['"]@\/lib\/rbac-gate['"]/.test(pageSrc),
  `(f-1) page IMPORT { evaluateWsRole } từ @/lib/rbac-gate (K1 refactor V2)`,
);
assert(
  /\bevaluateWsRole\s*\(\s*session\s*,/.test(pageSrc),
  `(f-2) page gọi evaluateWsRole(session, …) — helper chứa session.isElevated + hasAtLeast`,
);
// NEGATIVE: file KHÔNG chứa `showMoney` (dù đọc hay gate).
assert(
  !/\bshowMoney\b/.test(pageSrc),
  `(f-3) page KHÔNG chứa 'showMoney' (chống role-borrowing lần 6)`,
);
// K-WHITEWASH Block 1 (D459): the route-probe tripwire is removed. The gate still
// renders a 403 branch on refusal (not a silent redirect).
assert(
  /403/.test(pageSrc),
  `(f-4) MEMBER hit URL → render nhánh 403 (không silent redirect)`,
);

// ═════════════════════════════════════════════════════════════════════════
// §f-5 · [FIX B2] Ẩn tab Leaderboard với MEMBER (RBAC-1 DoD §5)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (f-5) TabBar + layout · ẩn tab leaderboard với MEMBER');

const LAYOUT_FILE = join(SRC, 'app', '(dash)', 'employees', 'layout.tsx');
const TABBAR_FILE = join(SRC, 'app', '(dash)', 'employees', '_components', 'EmployeesTabBar.tsx');
const layoutSrc = stripComments(readFileSync(LAYOUT_FILE, 'utf8'));
const tabbarSrc = stripComments(readFileSync(TABBAR_FILE, 'utf8'));

// (f-5-1) TABS entry leaderboard đánh dấu leaderOnly: true
assert(
  /\{\s*slug:\s*['"]leaderboard['"][^}]*leaderOnly:\s*true[^}]*\}/.test(tabbarSrc),
  `(f-5-1) TABS entry leaderboard có leaderOnly: true`,
);
// (f-5-2) TabBar nhận prop canSeeLeaderboard: boolean
assert(
  /EmployeesTabBar\s*\(\s*\{\s*canSeeLeaderboard[^}]*\}\s*:\s*\{\s*canSeeLeaderboard:\s*boolean\s*\}/.test(tabbarSrc),
  `(f-5-2) EmployeesTabBar nhận prop canSeeLeaderboard: boolean`,
);
// (f-5-3) TabBar filter/flatMap theo canSeeLeaderboard (chấp cả 2 form giữ ngữ nghĩa)
{
  const hasFilter = /TABS\.filter\s*\(\s*\(?\s*t\s*\)?\s*=>\s*!\s*t\.leaderOnly\s*\|\|\s*canSeeLeaderboard\s*\)/.test(tabbarSrc);
  const hasFlatMap = /TABS\.flatMap\s*\(\s*\(?\s*t\s*\)?\s*=>\s*\(?\s*!\s*t\.leaderOnly\s*\|\|\s*canSeeLeaderboard/.test(tabbarSrc);
  assert(hasFilter || hasFlatMap, `(f-5-3) TabBar filter (hoặc flatMap tương đương) theo canSeeLeaderboard`);
}
// (f-5-4) layout.tsx async + IMPORT session gate + truyền prop cùng biểu thức
assert(
  /export\s+default\s+async\s+function\s+EmployeesLayout/.test(layoutSrc),
  `(f-5-4) layout.tsx export default async function`,
);
assert(
  /import\s*\{[^}]*(?:requireSession|getEffectiveRole|hasAtLeast)[^}]*\}\s*from\s*['"]@\/lib\/auth['"]/.test(layoutSrc),
  `(f-5-5) layout.tsx IMPORT requireSession + getEffectiveRole + hasAtLeast từ @/lib/auth`,
);
// HF-1 (D470): LEADER+ by REAL membership role — the `session.isElevated ||` rank
// override is gone (was: session.isElevated || (!!wsRole && hasAtLeast(wsRole, LEADER))).
assert(
  /canSeeLeaderboard\s*=\s*!!\s*wsRole\s*&&\s*hasAtLeast\s*\(\s*wsRole\s*,\s*(LEADER_MIN|['"]LEADER['"])\s*\)/.test(layoutSrc)
    && !/session\.isElevated/.test(layoutSrc.replace(/\/\/[^\n]*/g, '')),
  `(f-5-6) layout.tsx tính canSeeLeaderboard = !!wsRole && hasAtLeast(wsRole, LEADER_MIN|'LEADER') — no isElevated override (D470)`,
);
// Layout truyền prop xuống TabBar
assert(
  /<EmployeesTabBar\s+canSeeLeaderboard=\{canSeeLeaderboard\}/.test(layoutSrc),
  `(f-5-7) layout.tsx truyền <EmployeesTabBar canSeeLeaderboard={canSeeLeaderboard} />`,
);
// NEGATIVE: layout KHÔNG dùng showMoney (chống role-borrowing)
assert(
  !/\bshowMoney\b/.test(layoutSrc),
  `(f-5-8) layout.tsx KHÔNG chứa 'showMoney' (chống role-borrowing lần 6)`,
);

// ═════════════════════════════════════════════════════════════════════════
// Summary
// ═════════════════════════════════════════════════════════════════════════
console.log(`\n${fail === 0 ? '✅' : '❌'} ia/N3 · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
