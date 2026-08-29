// IA/N8 (2026-08-13) · SOURCE-TRUTH GUARD cho bề mặt Finance.
//
// K5a · D125b (2026-08-17) · phần guard cho `/revenue-expense` v1 (Expense +
// Commission cùng trang · Ads tag placeholder) ĐÃ RÚT vì D125 giải cấu trúc
// trang: `/revenue-expense` → `/expenses` (nhà DÒNG RA), Commission ở lại
// dashboard/Analytics Hub, Ads Cost chuyển sang K5b widget trên Fund. Guard
// K5a NẰM ở tests/kt-k5a-expense-home.test.mjs. File này giữ MỖI phần
// analytics-hub tab (baseline 8 tab · slug thứ tự · tab AI redirect) — không
// dính /revenue-expense.
//
// Bất biến kiểm 1 điều (thu hẹp từ 2 sau §HF-TOMBSTONE-SWEEP 30/08 · Jason
// phán α · /ai/page.tsx bia mộ ĐÃ XOÁ · (f) BONUS redirect guard defunct):
//   (d) TabBar.tsx có ĐÚNG 8 tab, 7 slug đầu ĐÚNG TÊN + ĐÚNG THỨ TỰ
//       (whitelist mảng), tab 8 = 'ai'.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

const TAB_BAR = join(SRC, 'app', '(dash)', 'analytics-hub', '_components', 'TabBar.tsx');
const HUB_AI = join(SRC, 'app', '(dash)', 'analytics-hub', 'ai', 'page.tsx');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

console.log('\n▶ ia/N8 · Analytics Hub tab source-truth guard (thu hẹp sau K5a · D125b)');

const tabBarSrcRaw = readFileSync(TAB_BAR, 'utf8');
const tabBarSrc = stripComments(tabBarSrcRaw);
const hubAiSrcRaw = readFileSync(HUB_AI, 'utf8');

// ─── (d) TabBar đúng 8 tab · 7 slug đầu ĐÚNG TÊN + ĐÚNG THỨ TỰ ─────────
console.log('\n▪ (d) TabBar đúng 7 tab · 6 slug baseline đúng tên + đúng thứ tự (whitelist mảng)');
// D215 · HF-BONUS-SURFACE · slug 'budget-ring' + tab đã xoá — còn 7 tab.

const SLUG_RE = /slug:\s*'([a-z-]+)'/g;
const slugs = [];
let m;
while ((m = SLUG_RE.exec(tabBarSrc)) !== null) slugs.push(m[1]);

const EXPECTED_ORDER = [
  'net-profit',
  'commission',
  'total-pay',
  'total-ads',
  'expense',
  'top-projects',
  'ai',
];
assert(slugs.length === 7, `TabBar có đúng 7 slug (đo ${slugs.length})`);
assert(
  slugs[6] === 'ai',
  `tab cuối là 'ai' (đo '${slugs[6]}')`,
);
for (let i = 0; i < 6; i++) {
  assert(
    slugs[i] === EXPECTED_ORDER[i],
    `slug[${i}] = '${EXPECTED_ORDER[i]}' (đo '${slugs[i]}')`,
  );
}

const AI_HREF_RE = /slug:\s*'ai',\s*href:\s*'\/analytics-hub\/ai'/;
assert(AI_HREF_RE.test(tabBarSrc), "tab 'ai' href = '/analytics-hub/ai'");

const HUB_AI_QUERY_RE = /prisma\.aiInsight\.findMany/;
assert(
  HUB_AI_QUERY_RE.test(hubAiSrcRaw),
  'analytics-hub/ai/page.tsx bê nguyên query prisma.aiInsight.findMany',
);

// (f) BONUS · /ai redirect guard REMOVED by §HF-TOMBSTONE-SWEEP (30/08 · α'').
// Guard target /ai/page.tsx deleted per Jason phán α consistent policy.

// ─── SUMMARY ────────────────────────────────────────────────────────────
console.log(`\n▶ ia/N8 · finance-surface guard: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exit(1);
