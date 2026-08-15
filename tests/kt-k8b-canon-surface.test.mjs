// KT · K8b · CANON TIỀN v2 · BỀ MẶT — SOURCE-TRUTH GUARD.
//
// Đọc source thật bằng readFileSync (feedback_test_guard_reads_source).
// 5 nhóm bất biến (EXECUTOR §K8b V6):
//
//   (a) grep "Nợ chưa trả" toàn src/ = 0 — cả sau stripComments VÀ kể cả trong
//       comment (đây là đổi TỪ VỰNG D31b, không phải đổi logic). Baseline
//       trước K8b: 21 hit / 8 file.
//   (b) grep "thresholdAdvantage" trong src/ = 0 — rename V2 sang totalBonus.
//       Baseline trước K8b: 8 hit / 2 file.
//   (c) Leaderboard đúng 2 TRỤC (D34):
//       (c-1) LeaderboardRow whitelist chỉ có totalBonusUsd (không còn
//             totalPayUsd/totalAdsUsd/thresholdCredit/thresholdAdvantage/unpaid).
//       (c-2) Default sort = commReceivedUsd (Total Commissions · N4).
//       (c-3) ÂM: KHÔNG còn nhãn trục "hạn mức" / "Threshold · D6" ở UI.
//   (d) 2 consumer accrual (net-profit, total-ads) đi đường D31:
//       (d-1) net-profit populate cả 2 field D31 (`currAdsNetCostUsd` +
//             `prevAdsNetCostBaselineUsd`) trong PeriodDiffAccount.
//       (d-2) total-ads dùng netCostUsd làm curr + pickPrevNetCostBaseline
//             làm prev; KHÔNG còn pickPrevBaseline / spendTotalUsd làm curr.
//       (d-3) ÂM: không file nào trong 2 consumer accrual truyền
//             `totalSpendAmountUsd` làm vế prev CỦA accrual (§N6 trộn hệ).
//       (d-4) ÂM · CHỐNG DRIFT SCOPE: total-pay/page.tsx CÒN NGUYÊN vế
//             `paymentsTotalUsd` + `pickPrevBaseline` — chống worker "sửa
//             cho đều tay" một trang thuộc khối K10 riêng.
//   (e) ÂM · D31b: không xuất hiện chuỗi "sẽ phải trả" / "chưa bị charge"
//       trong src/ (cấm nhãn nợ cạnh Total Bonus).
//
// Nghiệm thu ĐỎ→XANH bằng 2 cặp đột biến 2 chiều:
//   • Cặp 1 · (a): khôi phục 1 chuỗi "Nợ chưa trả" vào một file src/ ⇒ ĐỎ.
//     ĐÚNG-VIẾT-KHÁC: đổi label 'Total Bonus' sang hằng `const LBL_BONUS =
//     'Total Bonus'` (giữ giá trị) ⇒ vẫn XANH (guard neo tồn tại chuỗi
//     "Nợ chưa trả", không neo cấu trúc "Total Bonus" viết ra sao).
//   • Cặp 2 · (d): bỏ `prevAdsNetCostBaselineUsd:` khỏi PeriodDiffAccount
//     ở net-profit/page.tsx ⇒ (d-1) ĐỎ. ĐÚNG-VIẾT-KHÁC: đổi thứ tự 2 field
//     `currAdsNetCostUsd` + `prevAdsNetCostBaselineUsd` khi truyền ⇒ vẫn
//     XANH (guard neo tồn tại từng key, không neo thứ tự).
//
// Revert đột biến bằng `cp` backup ĐÍCH ở scratchpad NGOÀI lucky-crm/ —
// TUYỆT ĐỐI KHÔNG `git checkout --` (luật never-git-checkout-uncommitted +
// backup-outside-tsc-scope).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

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

// Ripgrep-based count of a literal string trong src/ (cả comment). Dùng cho
// (a) "Nợ chưa trả" — đổi từ vựng D31b, comment cũng phải sạch.
function countHitsInSrc(needle) {
  try {
    const out = execSync(
      `grep -rn --include='*.ts' --include='*.tsx' --include='*.mjs' --include='*.mdx' -- ${JSON.stringify(needle)} .`,
      { cwd: SRC, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    );
    return out.split('\n').filter(Boolean).length;
  } catch (e) {
    // grep exit 1 = no matches.
    return 0;
  }
}

console.log('\n▶ kt/K8b · CANON v2 · BỀ MẶT source-truth guard');

// ═════════════════════════════════════════════════════════════════════════
// §a · KHÔNG còn "Nợ chưa trả" trong src/ (cả comment · từ vựng D31b)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (a) grep "Nợ chưa trả" toàn src/ = 0 (kể cả comment)');

const noDebtLabel = countHitsInSrc('Nợ chưa trả');
assert(
  noDebtLabel === 0,
  `(a-1) 0 hit "Nợ chưa trả" trong src/ (từ baseline 21 · K8b V1) — thực đo: ${noDebtLabel}`,
);

// ═════════════════════════════════════════════════════════════════════════
// §b · KHÔNG còn `thresholdAdvantage` trong src/
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (b) grep "thresholdAdvantage" trong src/ = 0');

const noThreshAdv = countHitsInSrc('thresholdAdvantage');
assert(
  noThreshAdv === 0,
  `(b-1) 0 hit "thresholdAdvantage" trong src/ (từ baseline 8 · K8b V2) — thực đo: ${noThreshAdv}`,
);

// ═════════════════════════════════════════════════════════════════════════
// §c · Leaderboard 2 TRỤC (D34)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (c) Leaderboard 2 trục · default sort commReceivedUsd');

const LB_QUERY_FILE = join(SRC, 'lib', 'team', 'leaderboard.ts');
const lbQuerySrc = stripComments(readFileSync(LB_QUERY_FILE, 'utf8'));
const LB_TABLE_FILE = join(SRC, 'app', '(dash)', 'employees', 'leaderboard', '_components', 'LeaderboardTable.tsx');
const lbTableSrc = stripComments(readFileSync(LB_TABLE_FILE, 'utf8'));

// (c-1) LeaderboardRow chỉ có totalBonusUsd cho trục B, KHÔNG còn 5 field cũ.
const rowMatch = /export\s+type\s+LeaderboardRow\s*=\s*\{([\s\S]*?)\n\};/.exec(lbQuerySrc);
assert(!!rowMatch, `(c-1-0) tìm được type LeaderboardRow`);
if (rowMatch) {
  const body = rowMatch[1];
  const keys = new Set(Array.from(body.matchAll(/^\s*(\w+)\s*:/gm)).map((m) => m[1]));
  assert(keys.has('totalBonusUsd'), `(c-1) LeaderboardRow có 'totalBonusUsd' (D34 trục B)`);
  const banned = ['totalPayUsd', 'totalAdsUsd', 'thresholdCreditUsd', 'thresholdAdvantageUsd', 'unpaidUsd'];
  for (const f of banned) {
    assert(!keys.has(f), `(c-1-ÂM) LeaderboardRow KHÔNG còn '${f}' (K8b bỏ)`);
  }
}

// (c-2) Default sort = commReceivedUsd (N4 · Total Commissions mặc định).
assert(
  /useState<SortKey>\s*\(\s*['"]commReceivedUsd['"]\s*\)/.test(lbTableSrc),
  `(c-2) default sort = 'commReceivedUsd' (Total Commissions mặc định · N4)`,
);

// (c-3) ÂM: KHÔNG còn nhãn trục "Threshold · D6" hay "hạn mức".
assert(
  !/Threshold\s*·\s*D6/.test(lbTableSrc),
  `(c-3-ÂM) KHÔNG còn nhãn 'Threshold · D6' ở header (D34 bỏ trục hạn mức)`,
);
assert(
  /Total\s+Bonus\s*·\s*K8b\s*·\s*D34/.test(lbTableSrc),
  `(c-3) Có nhãn trục 'Total Bonus · K8b · D34' ở header`,
);

// ═════════════════════════════════════════════════════════════════════════
// §d · 2 consumer accrual đi đường D31 · total-pay KHÔNG bị đụng
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (d) net-profit + total-ads → đường D31 · total-pay unchanged');

const NP_FILE = join(SRC, 'app', '(dash)', 'analytics-hub', 'net-profit', 'page.tsx');
const npSrc = stripComments(readFileSync(NP_FILE, 'utf8'));
const TA_FILE = join(SRC, 'app', '(dash)', 'analytics-hub', 'total-ads', 'page.tsx');
const taSrc = stripComments(readFileSync(TA_FILE, 'utf8'));
const TP_FILE = join(SRC, 'app', '(dash)', 'analytics-hub', 'total-pay', 'page.tsx');
const tpSrc = stripComments(readFileSync(TP_FILE, 'utf8'));

// (d-1) net-profit populate cả 2 field D31 khi build PeriodDiffAccount.
assert(
  /currAdsNetCostUsd\s*:\s*a\.netCostUsd\s*==\s*null/.test(npSrc),
  `(d-1a) net-profit populate 'currAdsNetCostUsd: a.netCostUsd ...' trong PeriodDiffAccount`,
);
assert(
  /prevAdsNetCostBaselineUsd\s*:\s*pickPrevNetCostBaseline\s*\(/.test(npSrc),
  `(d-1b) net-profit populate 'prevAdsNetCostBaselineUsd: pickPrevNetCostBaseline(...)'`,
);
assert(
  /import\s*\{[^}]*\bpickPrevNetCostBaseline\b[^}]*\}\s*from\s*['"]@\/lib\/analytics\/period-diff['"]/.test(npSrc),
  `(d-1c) net-profit IMPORT pickPrevNetCostBaseline từ period-diff`,
);

// (d-2) total-ads dùng netCostUsd làm curr + pickPrevNetCostBaseline làm prev.
assert(
  /const\s+curr\s*=\s*r\.netCostUsd\s*==\s*null\s*\?\s*0\s*:\s*Number\s*\(\s*r\.netCostUsd/.test(taSrc),
  `(d-2a) total-ads: curr = r.netCostUsd (D31)`,
);
assert(
  /const\s+prev\s*=\s*pickPrevNetCostBaseline\s*\(/.test(taSrc),
  `(d-2b) total-ads: prev = pickPrevNetCostBaseline(...)`,
);
assert(
  !/const\s+curr\s*=\s*r\.spendTotalUsd\s*==\s*null/.test(taSrc),
  `(d-2c-ÂM) total-ads: KHÔNG còn 'curr = r.spendTotalUsd' (legacy D31b thay thế)`,
);
assert(
  !/pickPrevBaseline\s*\(/.test(taSrc),
  `(d-2d-ÂM) total-ads: KHÔNG còn pickPrevBaseline (legacy)`,
);

// (d-3) ÂM: 2 consumer accrual KHÔNG truyền totalSpendAmountUsd làm vế prev
// của ACCRUAL. Cụ thể: pickPrevBaseline(...) chỉ được phép trả `cash-side`
// baseline. Trong net-profit, `prevBaselineUsd` (cash) đi qua nó là hợp lệ;
// nhưng `prevAdsNetCostBaselineUsd` PHẢI đi qua pickPrevNetCostBaseline.
// Guard: neo cụ thể — accrual field D31 không được nhận giá trị từ pickPrevBaseline.
assert(
  !/prevAdsNetCostBaselineUsd\s*:\s*pickPrevBaseline\s*\(/.test(npSrc),
  `(d-3a-ÂM) net-profit: prevAdsNetCostBaselineUsd KHÔNG nhận từ pickPrevBaseline (trộn hệ)`,
);
// total-ads: KHÔNG có bất kỳ tham chiếu totalSpendAmountUsd nào.
assert(
  !/totalSpendAmountUsd/.test(taSrc),
  `(d-3b-ÂM) total-ads: KHÔNG còn 'totalSpendAmountUsd' (trộn hệ D31)`,
);

// (d-4) K10 landed (2026-08-15 · D83): total-pay chuyển vế cash sang
// `pickPrevPaymentsBaseline` (cùng hệ với `curr = r.paymentsTotalUsd`).
// Guard cũ ("K10 territory") rebase → giờ chốt K10 đã áp đúng picker.
assert(
  /const\s+curr\s*=\s*r\.paymentsTotalUsd\s*==\s*null/.test(tpSrc),
  `(d-4a) total-pay: 'curr = r.paymentsTotalUsd' (không đổi K8b→K10)`,
);
assert(
  /const\s+prev\s*=\s*pickPrevPaymentsBaseline\s*\(/.test(tpSrc),
  `(d-4b) total-pay: 'prev = pickPrevPaymentsBaseline(...)' (K10 landed · cùng hệ cash)`,
);
assert(
  !/pickPrevNetCostBaseline/.test(tpSrc),
  `(d-4c-ÂM) total-pay: KHÔNG có pickPrevNetCostBaseline (chống trộn hệ · cash≠accrual)`,
);

// ═════════════════════════════════════════════════════════════════════════
// §e · D31b · không nhãn / icon / thang màu mang nghĩa "cảnh báo — nợ"
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (e) D31b · KHÔNG nhãn/icon/thang màu cảnh báo cạnh Total Bonus');

const debtLabels = ['sẽ phải trả', 'chưa bị charge'];
for (const lbl of debtLabels) {
  const n = countHitsInSrc(lbl);
  assert(n === 0, `(e-${lbl.replace(/\s+/g, '-')}) 0 hit "${lbl}" trong src/ — thực đo: ${n}`);
}

// (e-3) K8b-FIX-1 · ÂM · icon `warning` KHÔNG xuất hiện cạnh nhãn "Total
// Bonus" trong BudgetRingW9. Icon `warning` mang semantic cảnh báo — D31b
// bảo Total Bonus là khuyến mãi, không phải cảnh báo. Đổi sang
// `card_giftcard` (finance/money surface slot).
const W9_FILE = join(SRC, 'app', '(dash)', 'dashboard', 'widgets', 'BudgetRingW9.tsx');
const w9Src = stripComments(readFileSync(W9_FILE, 'utf8'));
// Anchor: `<Icon ... name="warning" ...` xuất hiện trong 30 ký tự trước
// "Total Bonus" literal ở JSX render (không bắt trong comment nhờ stripComments
// đã bỏ). Regex nới cho phép đổi thứ tự attributes / quote form.
assert(
  !/<Icon\s+[^>]*name=(?:["']warning["']|\{\s*["']warning["']\s*\})[^>]*\/>\s*Total\s+Bonus/.test(w9Src),
  `(e-3-ÂM · K8b-FIX-1) BudgetRingW9 KHÔNG dùng Icon 'warning' cạnh nhãn Total Bonus (D31b · đổi sang card_giftcard)`,
);
assert(
  /<Icon\s+[^>]*name=(?:["']card_giftcard["']|\{\s*["']card_giftcard["']\s*\})[^>]*\/>\s*Total\s+Bonus/.test(w9Src),
  `(e-3-DƯƠNG) BudgetRingW9 dùng Icon 'card_giftcard' cạnh nhãn Total Bonus (semantic khuyến mãi)`,
);

// (e-4) K8b-FIX-1 · ÂM · thang màu 2 file budget-ring KHÔNG dùng tone
// "bad" (rose/badge-bad) — Total Bonus không có mức "xấu" (D31b).
const BR_FILE = join(SRC, 'app', '(dash)', 'analytics-hub', 'budget-ring', 'page.tsx');
const brSrc = stripComments(readFileSync(BR_FILE, 'utf8'));
for (const [tag, src] of [['BudgetRingW9', w9Src], ['budget-ring/page', brSrc]]) {
  assert(
    !/stroke-rose-\d/.test(src),
    `(e-4-${tag}-ÂM) KHÔNG dùng 'stroke-rose-*' cho Total Bonus (thang 1 chiều, không có mức "xấu")`,
  );
  assert(
    !/text-status-bad-line/.test(src),
    `(e-4-${tag}-text-ÂM) KHÔNG dùng 'text-status-bad-line' cho Total Bonus`,
  );
  assert(
    !/var\(--badge-bad-bg\)/.test(src),
    `(e-4-${tag}-token-ÂM) KHÔNG dùng token '--badge-bad-bg' cho Total Bonus`,
  );
}

// ═════════════════════════════════════════════════════════════════════════
// Summary
// ═════════════════════════════════════════════════════════════════════════
console.log(`\n${fail === 0 ? '✅' : '❌'} kt/K8b · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
