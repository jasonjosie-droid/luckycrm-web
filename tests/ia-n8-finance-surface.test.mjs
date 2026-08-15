// IA/N8 (2026-08-13) · SOURCE-TRUTH GUARD cho bề mặt Finance còn thiếu:
//   · route MỚI /revenue-expense v1 (bảng theo tháng · Expense + Commission · Ads tag)
//   · tab AI thứ 8 của Analytics Hub + redirect /ai → /analytics-hub/ai (CUỐI)
//
// Đọc source thật bằng readFileSync (KHÔNG mirror hằng số — luật mẹ
// second-copy-always-drifts). Bất biến kiểm 5 điều (EXECUTOR §13 V4):
//
//   (a) revenue-expense/page.tsx KHÔNG cộng/trừ giữa biến expense* và
//       commission* (đo trên STRIPPED source, regex neo tới ranh giới cú
//       pháp `,` `)` `\n` — không substring). Đây là CANON §5 luật ghép hệ.
//   (b) cột Ads (period) render qua nhánh "chờ dữ liệu", KHÔNG có literal 0
//       cho cột này. Kiểm bằng grep literal "chờ dữ liệu statement-period"
//       tồn tại + kiểm hàm KHÔNG khai `adsUsd` / `adsPeriod*` = 0.
//   (c) USD helper là IMPORT từ '@/lib/analytics/commission-usd' — cấm chép
//       thân hàm (project_lkcrm_money_principles_v1). Whitelist import path,
//       kiểm KHÔNG khai lại `function commissionRowUsd`.
//   (d) TabBar.tsx có ĐÚNG 8 tab, 7 slug đầu ĐÚNG TÊN + ĐÚNG THỨ TỰ
//       (whitelist mảng), tab 8 = 'ai'.
//   (e) revenue-expense/page.tsx có <ExplainButton topic="billing-canon" — 1
//       call-site duy nhất trong file (PLAN §4.6 MỚI 2/4).
//   (f) BONUS · /ai/page.tsx là redirect thuần → /analytics-hub/ai (nhánh V3).
//       KHÔNG import prisma nữa (nội dung đã bê sang analytics-hub/ai/).
//
// Nghiệm thu ĐỎ→XANH bằng đột biến 2 chiều (EXECUTOR §13 V4 mẫu):
//   • SAI: thêm `const net = commissionUsd - expenseUsd` vào revenue-expense
//     → ĐỎ (a) · ĐÚNG-VIẾT-KHÁC: rename `totalExpUsd → sumExpUsd` giữ hình
//     `.reduce((s, m) => s + bucket[m].expUsd, 0)` → XANH.
//   • SAI: xoá <ExplainButton topic="billing-canon" khỏi revenue-expense
//     → ĐỎ (e) · ĐÚNG-VIẾT-KHÁC: bọc trong wrapper <div> giữ nút → XANH.
//   • SAI: swap thứ tự 2 tab cũ (VD 'commission' ↔ 'total-pay') → ĐỎ (d) ·
//     ĐÚNG-VIẾT-KHÁC: rename biến `TABS → HUB_TABS` giữ thứ tự → XANH.
//   • SAI: khai lại `function commissionRowUsd(...)` trong file → ĐỎ (c) ·
//     ĐÚNG-VIẾT-KHÁC: rename biến local sau helper call → XANH.
// Revert đột biến bằng `cp` backup ở scratchpad — KHÔNG `git checkout --`.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

const REV_EXP = join(SRC, 'app', '(dash)', 'revenue-expense', 'page.tsx');
const TAB_BAR = join(SRC, 'app', '(dash)', 'analytics-hub', '_components', 'TabBar.tsx');
const HUB_AI = join(SRC, 'app', '(dash)', 'analytics-hub', 'ai', 'page.tsx');
const AI_LEGACY = join(SRC, 'app', '(dash)', 'ai', 'page.tsx');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

/**
 * Strip line + block + JSX comments để guard match CODE thật, không phải
 * comment (feedback_source_truth_guard_regex_anchors). Giữ vị trí ký tự.
 */
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

console.log('\n▶ ia/N8 · Revenue&Expense + Analytics Hub tab AI source-truth guard');

const revExpSrcRaw = readFileSync(REV_EXP, 'utf8');
const revExpSrc = stripComments(revExpSrcRaw);
const tabBarSrcRaw = readFileSync(TAB_BAR, 'utf8');
const tabBarSrc = stripComments(tabBarSrcRaw);
const hubAiSrcRaw = readFileSync(HUB_AI, 'utf8');
const aiLegacySrcRaw = readFileSync(AI_LEGACY, 'utf8');
const aiLegacySrc = stripComments(aiLegacySrcRaw);

// ─── (a) CẤM cộng/trừ giữa biến expense* và commission* ─────────────────
console.log('\n▪ (a) revenue-expense KHÔNG cộng/trừ giữa biến expense* và commission* (CANON §5)');

// Bắt các danh từ có tên chứa "exp*" (expUsd/expenseUsd/expVnd/totalExp*) TRỘN
// với "comm*" (commUsd/commissionUsd/totalComm*) qua toán tử +/-.
// Regex 2 chiều: exp* [+-] comm* HOẶC comm* [+-] exp*. Ranh giới sau: `,` `)` `\n`.
const BAD_MIX_A = /\b(?:total)?[Ee]xp(?:ense)?[A-Za-z]*\s*[+\-]\s*(?:total)?[Cc]omm(?:ission)?[A-Za-z]*(?=\s*[,)\n;])/;
const BAD_MIX_B = /\b(?:total)?[Cc]omm(?:ission)?[A-Za-z]*\s*[+\-]\s*(?:total)?[Ee]xp(?:ense)?[A-Za-z]*(?=\s*[,)\n;])/;
assert(
  !BAD_MIX_A.test(revExpSrc) && !BAD_MIX_B.test(revExpSrc),
  'KHÔNG có biểu thức `expX ± commX` hoặc `commX ± expX` (2 cột KHÁC TRỤC — cấm cộng ra "lãi")',
);

// Control DƯƠNG: có ít nhất 1 hàm .reduce cho từng cột riêng (chứng minh cách
// tính tổng RIÊNG BIỆT, không lẫn). Nếu ai đó xoá 2 reduce này thay bằng biểu
// thức trộn thì assertion trên sẽ nổ.
const RED_EXP = /reduce\(\([^)]*\)\s*=>\s*[^+]+\+\s*bucket\[[^\]]+\]\.expUsd/;
const RED_COMM = /reduce\(\([^)]*\)\s*=>\s*[^+]+\+\s*bucket\[[^\]]+\]\.commUsd/;
assert(RED_EXP.test(revExpSrc), '(control+) có reduce cộng riêng cột expUsd theo tháng');
assert(RED_COMM.test(revExpSrc), '(control+) có reduce cộng riêng cột commUsd theo tháng');

// ─── (b) cột Ads (period) render qua nhánh "chờ dữ liệu" ───────────────
console.log('\n▪ (b) cột Ads (period) render tag "chờ dữ liệu statement-period", KHÔNG literal 0');

const ADS_TAG_RE = /chờ dữ liệu statement-period/;
assert(ADS_TAG_RE.test(revExpSrc), 'render tag "chờ dữ liệu statement-period" tồn tại (không 0, không xấp xỉ)');

// KHÔNG khai biến `adsUsd = 0` / `adsPeriod = 0` cho cột này. Ranh giới: tên
// biến khớp `ads*` mà GÁN literal 0 sẽ ĐỎ. Không kiểm số 0 tràn lan trong
// file (0 hợp lệ ở nfUsd config, v.v.) — chỉ khớp assignment tới biến ads*.
const ADS_ZERO_RE = /\b(?:const|let|var)\s+ads[A-Za-z]*\s*=\s*0\b/;
assert(!ADS_ZERO_RE.test(revExpSrc), 'KHÔNG khai biến ads* = 0 (per-click "—" luật cockpit-D)');

// ─── (c) USD helper là IMPORT, không chép thân hàm ─────────────────────
console.log('\n▪ (c) commissionRowUsd IMPORT từ @/lib/analytics/commission-usd (cấm chép thân hàm)');

// K3b V5 (2026-08-15) · rewrite commissionRowUsd → WithCtx variant (chấp nhận ctx).
// Guard giữ cùng invariant "1 nguồn USD chung" nhưng nới name để chấp nhận cả 2 alias.
const IMPORT_HELPER_RE = /import\s*\{[^}]*\bcommissionRowUsd(?:WithCtx)?\b[^}]*\}\s*from\s*['"]@\/lib\/analytics\/commission-usd['"]/;
assert(
  IMPORT_HELPER_RE.test(revExpSrc),
  'import { commissionRowUsd | commissionRowUsdWithCtx } từ @/lib/analytics/commission-usd (1 nguồn USD chung · K3b V5)',
);

const REDEFINE_HELPER_RE = /function\s+commissionRowUsd\s*\(/;
assert(
  !REDEFINE_HELPER_RE.test(revExpSrc),
  'KHÔNG khai lại `function commissionRowUsd(...)` trong file (second-copy-always-drifts)',
);

// ─── (d) TabBar đúng 8 tab · 7 slug đầu ĐÚNG TÊN + ĐÚNG THỨ TỰ ─────────
console.log('\n▪ (d) TabBar đúng 8 tab · 7 slug baseline đúng tên + đúng thứ tự (whitelist mảng)');

// Extract slug array theo thứ tự xuất hiện.
const SLUG_RE = /slug:\s*'([a-z-]+)'/g;
const slugs = [];
let m;
while ((m = SLUG_RE.exec(tabBarSrc)) !== null) slugs.push(m[1]);

const EXPECTED_ORDER = [
  'net-profit',
  'commission',
  'total-pay',
  'total-ads',
  'budget-ring',
  'expense',
  'top-projects',
  'ai',
];
assert(slugs.length === 8, `TabBar có đúng 8 slug (đo ${slugs.length})`);
assert(
  slugs[7] === 'ai',
  `tab thứ 8 là 'ai' (đo '${slugs[7]}')`,
);
// So sánh 7 tab đầu theo thứ tự đã shipped (Phase A) — KHÔNG được swap.
for (let i = 0; i < 7; i++) {
  assert(
    slugs[i] === EXPECTED_ORDER[i],
    `slug[${i}] = '${EXPECTED_ORDER[i]}' (đo '${slugs[i]}')`,
  );
}

// href của tab AI phải là /analytics-hub/ai (đúng route bê sang).
const AI_HREF_RE = /slug:\s*'ai',\s*href:\s*'\/analytics-hub\/ai'/;
assert(AI_HREF_RE.test(tabBarSrc), "tab 'ai' href = '/analytics-hub/ai'");

// analytics-hub/ai/page.tsx tồn tại và có prisma.aiInsight (bê đủ query).
const HUB_AI_QUERY_RE = /prisma\.aiInsight\.findMany/;
assert(
  HUB_AI_QUERY_RE.test(hubAiSrcRaw),
  'analytics-hub/ai/page.tsx bê nguyên query prisma.aiInsight.findMany',
);

// ─── (e) ExplainButton topic="billing-canon" ────────────────────────────
console.log('\n▪ (e) revenue-expense có <ExplainButton topic="billing-canon" (PLAN §4.6 MỚI 2/4)');

const EXPLAIN_BUTTON_RE = /<ExplainButton\s+topic="billing-canon"/g;
const explainHits = (revExpSrc.match(EXPLAIN_BUTTON_RE) ?? []).length;
assert(
  explainHits === 1,
  `có đúng 1 <ExplainButton topic="billing-canon" trong revenue-expense/page.tsx (đo ${explainHits})`,
);

// ─── (f) BONUS · /ai redirect thuần ────────────────────────────────────
console.log('\n▪ (f) /ai/page.tsx redirect thuần → /analytics-hub/ai (V3 CUỐI)');

const REDIRECT_TARGET_RE = /redirect\(\s*['"]\/analytics-hub\/ai['"]\s*\)/;
assert(
  REDIRECT_TARGET_RE.test(aiLegacySrc),
  "/ai/page.tsx gọi redirect('/analytics-hub/ai')",
);
const AI_PRISMA_RE = /prisma\./;
assert(
  !AI_PRISMA_RE.test(aiLegacySrc),
  '/ai/page.tsx KHÔNG còn import/dùng prisma (nội dung đã bê sang analytics-hub/ai/)',
);

// ─── SUMMARY ────────────────────────────────────────────────────────────
console.log(`\n▶ ia/N8 · finance-surface guard: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
