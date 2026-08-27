// project-cockpit · Phase F (2026-08-11) — trục thời gian tiền + take-limit guard.
//
// 🟥 KHỐI F canh 3 lỗi cấu trúc trong `src/lib/cockpit/fetch-data.ts`:
//   F1 · comm phải LUỸ KẾ TOÀN THỜI (cùng trục với money) — 7 chỉ số suy
//        diễn (EPC/ROI/biên/PL cash+accrual) trước đó chéo trục vì
//        `loadCommission` lọc theo `ctx.range` trong khi money là
//        luỹ kế. Xem `feedback_lkcrm_money_principles_v1.md` §N6b.
//   F2 · `CockpitScope` PHẢI phơi `moneyAxis` — không có nhãn thì UI dựng
//        băng cạnh chỉ số accrual/cash sẽ nói dối "theo khung ngày".
//   F3 · 3 call-site `take:` phải đi qua helper `takeWithWarn` (một nguồn
//        — luật mẹ [[second-copy-always-drifts]]), helper phải cảnh báo
//        khi `rows.length >= limit`.
//
// 🟥 GUARD ĐỌC SOURCE THẬT bằng `readFileSync` — mirror = tài liệu, không
// bằng chứng ([[feedback-test-guard-reads-source]]).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ cockpit-f · axis-guard + take-limit warn (source-truth)');

const fetchSrc = readFileSync(join(SRC, 'lib', 'cockpit', 'fetch-data.ts'), 'utf8');
const typesSrc = readFileSync(join(SRC, 'lib', 'cockpit', 'types.ts'), 'utf8');
// §HF-3 (28/08) · takeWithWarn dời sang nhà chung `../query/take-with-warn.ts`
// (ARCH §5 · D148 · MASTER phán). Đọc source thật từ đó.
const twwSrc   = readFileSync(join(SRC, 'lib', 'query',   'take-with-warn.ts'), 'utf8');
const capsSrc  = readFileSync(join(SRC, 'lib', 'query',   'caps.ts'), 'utf8');
// §HF-3 · aggregateAccounts dời sang sidecar `./aggregate-accounts.mjs`
// (P1-(c)-REV lối α). Đọc source thật từ đó cho F1 (loadCommission GIỮ nguyên
// ở fetch-data.ts — chỉ aggregate dời).

// Bỏ comment `// …` để check chuỗi CODE — comment giải thích lịch sử phải
// được phép (không phải false-positive).
function stripLineComments(src) {
  return src.split('\n').map((line) => {
    const i = line.indexOf('//');
    return i >= 0 ? line.slice(0, i) : line;
  }).join('\n');
}
const fetchCode = stripLineComments(fetchSrc);

// ═══════════════════════════════════════════════════════════════════════════
// §F1 · comm về LUỸ KẾ TOÀN THỜI + moneyAxis phơi ra CockpitScope
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §F1 · loadCommission KHÔNG lọc theo ctx.range/entryDate');

// (F1-a) Trích thân function `loadCommission` (từ signature đến
// dấu `}` cuối cùng của function — dùng phương pháp balance-brace không
// khả dụng trong regex, thay bằng lấy đến trước function kế tiếp).
const commFnMatch = fetchCode.match(
  /async function loadCommission\([\s\S]*?\n\}\n/,
);
assert(!!commFnMatch, '(F1-a) trích được thân loadCommission');

if (commFnMatch) {
  const body = commFnMatch[0];

  // 🟥 Cấm mọi dấu hiệu "lọc theo kỳ" — 4 định danh + 2 cụm WHERE.
  // Neo tới cú pháp (dấu `:` hoặc `(`) để tránh false-positive trong tên biến.
  const forbiddenDateSignals = [
    { pat: /\bctx\.range\b/,           label: 'ctx.range' },
    { pat: /\bentryDate\s*:/,          label: 'entryDate: (Prisma WHERE)' },
    { pat: /\bearnedMonth\s*:/,        label: 'earnedMonth: (Prisma select/where)' },
    { pat: /\bearnedMonthOf\s*\(/,     label: 'earnedMonthOf( (post-filter)' },
    { pat: /\bwidenEntryDateRange\s*\(/, label: 'widenEntryDateRange(' },
    { pat: /\bymdVN\s*\(/,             label: 'ymdVN(' },
  ];
  for (const { pat, label } of forbiddenDateSignals) {
    assert(!pat.test(body),
      `(F1-a) loadCommission KHÔNG chứa '${label}' (comm phải LUỸ KẾ)`);
  }

  // 🟥 Positive: hàm PHẢI vẫn giữ chống trục USD (currency filter) — không
  // được vô tình bỏ luôn khi dọn code date-filter.
  assert(/\.currency\s*\|\|\s*['"]{2}\s*\)\.toUpperCase\(\)\s*!==\s*['"]USD['"]/.test(body),
    '(F1-a) loadCommission vẫn giữ filter currency === USD');
}

// (F1-b) `CockpitScope` PHẢI có field `moneyAxis` (type khai báo).
console.log('\n▪ §F1 · CockpitScope phơi moneyAxis');

// Trích khai báo type CockpitScope (từ dấu `{` đến `};` khớp).
const scopeTypeMatch = typesSrc.match(
  /export type CockpitScope\s*=\s*\{([\s\S]*?)\n\};/,
);
assert(!!scopeTypeMatch, '(F1-b) trích được declaration CockpitScope');
if (scopeTypeMatch) {
  const scopeBody = scopeTypeMatch[1];
  // Neo tới `:` (kết thúc tên field) + tên type — không substring.
  assert(/\bmoneyAxis\s*:\s*CockpitMoneyAxis\b/.test(scopeBody),
    '(F1-b) CockpitScope có field `moneyAxis: CockpitMoneyAxis`');
}
// Type CockpitMoneyAxis phải là union có 'cumulative'.
assert(/export type CockpitMoneyAxis\s*=\s*[^;]*['"]cumulative['"]/.test(typesSrc),
  '(F1-b) types.ts export CockpitMoneyAxis chứa literal `cumulative`');

// (F1-c) fetch-data.ts assemble PHẢI gán `moneyAxis: 'cumulative'` vào scope.
// Neo tới kết thúc chuỗi + dấu `,` hoặc newline — không substring.
const scopeAssignMatch = fetchCode.match(
  /const scope\s*:\s*CockpitScope\s*=\s*\{([\s\S]*?)\n\s*\};/,
);
assert(!!scopeAssignMatch, '(F1-c) trích được literal const scope: CockpitScope = { … }');
if (scopeAssignMatch) {
  const body = scopeAssignMatch[1];
  assert(/\bmoneyAxis\s*:\s*['"]cumulative['"]\s*[,\n]/.test(body),
    "(F1-c) scope literal có `moneyAxis: 'cumulative',`");
}

// (F1-d) Cache prefix phải BUMP khi payload có chiều mới. c1..c3 KHÔNG được còn.
// IA/N0 (2026-08-12): thêm bump c2→c3 khi rename payload field header id → offerId.
// §K6-β3-b-2 (2026-08-24 · D226): bump c3→c4 khi thêm segment `tb<0/1>` gate
// permKey `totalBonus` — chống rò Total Bonus chéo qua bucket.
// Guard neo prefix hiện tại — mỗi lần bump phải cập nhật cả 3 giá trị dưới đây
// (không để c-cũ và c-mới song song, tránh 2 shape payload lẫn nhau trong cache).
assert(!/'cockpit-c'\s*,\s*'c1'/.test(fetchCode),
  "(F1-d) cache key KHÔNG còn segment 'c1' (bump khi thêm chiều moneyAxis)");
assert(!/'cockpit-c'\s*,\s*'c2'/.test(fetchCode),
  "(F1-d) cache key KHÔNG còn segment 'c2' (bump c2→c3 sau IA/N0 rename)");
assert(!/'cockpit-c'\s*,\s*'c3'/.test(fetchCode),
  "(F1-d) cache key KHÔNG còn segment 'c3' (bump c3→c4 sau §K6-β3-b-2 D226)");
assert(/'cockpit-c'\s*,\s*'c4'/.test(fetchCode),
  "(F1-d) cache key có segment 'c4' (bump c3→c4 sau §K6-β3-b-2 D226)");

// ═══════════════════════════════════════════════════════════════════════════
// §F2 · trung thực hoá inv1 — doc violatingCids khớp phép đo
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §F2 · violatingCids doc phải khớp SQL đo (không còn ≥2 refCode)');

// (F2-a) Doc CŨ nói "CID có ≥2 refCode trong topAds" — không khớp SQL đo
// bằng `derivedRefCode <> refCode`. Doc cũ đã DRIFT, xoá.
assert(!/≥2\s*refCode\s*trong\s*topAds|>=\s*2\s*refCode\s*trong\s*topAds/.test(typesSrc),
  '(F2-a) types.ts KHÔNG còn doc cũ "≥2 refCode trong topAds"');
// (F2-b) Doc mới PHẢI nhắc `derivedRefCode` (tên field SQL guard đọc) —
// khớp thứ SQL thật sự đo.
const inv1TypeMatch = typesSrc.match(
  /export type CockpitInv1Flag\s*=\s*\{([\s\S]*?)\n\};/,
);
assert(!!inv1TypeMatch, '(F2-b) trích được type CockpitInv1Flag');
if (inv1TypeMatch) {
  const body = inv1TypeMatch[1];
  assert(/derivedRefCode/.test(body),
    '(F2-b) doc violatingCids nhắc `derivedRefCode` (khớp SQL guard)');
  // Doc PHẢI ghim "trung thực" (0-cấu-trúc / rỗng cấu trúc) — chống khối
  // D dựng băng đỏ "0 vi phạm" tưởng thật.
  assert(/RỖNG\s+THEO\s+CẤU\s+TRÚC|0-c[ấa]u-tr[úu]c|c[ấa]u\s+tr[úu]c/i.test(body),
    '(F2-b) doc violatingCids ghim "RỖNG THEO CẤU TRÚC" (khối D không dựng băng đỏ oan)');
}

// ═══════════════════════════════════════════════════════════════════════════
// §F3 · takeWithWarn helper + 3 call-site qua helper
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ §F3 · takeWithWarn helper + 3 call-site không còn take: literal');

// (F3-a) Helper PHẢI tồn tại + so `rows.length >= <identifier>` + `console.warn`.
//
// 🟥 Neo tới CẤU TRÚC không tên biến — L7 chiều 2 [[review-beyond-the-diff]]:
// helper hợp lệ có thể đặt param `limit` HOẶC `cap` HOẶC `n`; guard ép tên
// = chặn refactor hợp lệ ⇒ phiên sau đọc thông điệp fail không khớp việc
// mình vừa làm ⇒ gỡ guard (L4). Guard chỉ chấm 3 thứ đo được: (i) `>=`
// so `rows.length` với 1 identifier, (ii) có `console.warn`, (iii) message
// nội suy đúng 3 template expression (identifier tuỳ ý).
//
// §HF-3 (28/08) · helper DỜI sang `../query/take-with-warn.ts` (ARCH §5).
// Đọc source THẬT ở nhà mới; sig đổi từ `async function` sang
// `export async function` — regex vẫn khớp ở phần `async function ...`.
const helperMatch = twwSrc.match(
  /async function takeWithWarn<[^>]+>\([\s\S]*?\n\}/,
);
assert(!!helperMatch, '(F3-a) trích được async function takeWithWarn<T>(…) { … } ở nhà chung ../query/');
if (helperMatch) {
  const body = helperMatch[0];
  // 🟥 `rows.length` — neo cú pháp property access + neo tới `)` đóng
  // biểu thức so sánh.  `\w+` giữ được ca rename (limit→cap vẫn XANH); `)`
  // chặn ca thêm vế biến điều kiện thành KHÔNG BAO GIỜ true — ví dụ đột
  // biến reviewer `>= limit + 1` (rows.length ≤ limit theo Prisma take ⇒
  // >= limit+1 chết im). Tiền lệ neo `)` là vòng 3 review Cockpit C.
  // Cấm `>` (miss chạm chính xác trần) và `===` (miss ca vượt).
  assert(/rows\.length\s*>=\s*\w+\s*\)/.test(body),
    '(F3-a) takeWithWarn so `rows.length >= <ident>)` — neo `)` chặn ca `>= limit + 1`');
  assert(!/\brows\.length\s*(?:>[^=]|===)/.test(body),
    '(F3-a) takeWithWarn KHÔNG dùng `rows.length >` hay `===` (miss ca chạm/vượt)');
  assert(/\bconsole\.warn\s*\(/.test(body),
    '(F3-a) takeWithWarn có `console.warn(` khi chạm trần');
  // Message phải nội suy tối thiểu 3 template expression để log khả dụng
  // khi grep — 1 nhãn function + 1 số row + 1 giới hạn. Tên identifier tự do.
  const interpolationCount = (body.match(/\$\{[^}]+\}/g) || []).length;
  assert(interpolationCount >= 3,
    `(F3-a) warn message có ≥3 template expression (label/rows/limit) — thấy ${interpolationCount}`);
  // Nhắc chuỗi `take` trong message để log grep được (nội dung độc lập với tên biến).
  assert(/take/.test(body),
    '(F3-a) warn message nhắc chữ `take` (grep-able)');
}

// (F3-b) 4 call-site literal `take: <number>` phải KHÔNG CÒN — chỉ còn
// `take: CAP_*` (nguồn duy nhất, nhà chung). Đếm literal-number-only.
//
// §HF-3 (28/08) · tên hằng đổi `LIMIT_*` → `CAP_*` và dời sang
// `../query/caps.ts`. Hằng cũ đã xoá cùng khối HF-3.
const literalTakeCount = (fetchCode.match(/\btake\s*:\s*\d[\d_]*\b/g) || []).length;
assert(literalTakeCount === 0,
  `(F3-b) fetch-data.ts KHÔNG còn \`take: <literal number>\` — đếm: ${literalTakeCount}`);
// 3 constants CAP_ACCOUNTS · CAP_COMMISSION · CAP_INV1_UNRESOLVED phải được
// dùng làm `take:` — chống ai đó xoá `take:` luôn.
for (const name of ['CAP_ACCOUNTS', 'CAP_COMMISSION', 'CAP_INV1_UNRESOLVED']) {
  const re = new RegExp(`\\btake\\s*:\\s*${name}\\b`);
  assert(re.test(fetchCode),
    `(F3-b) có \`take: ${name}\` trong 1 findMany call`);
  // Hằng khai ở caps.ts.
  const defRe = new RegExp(`\\bexport\\s+const\\s+${name}\\s*=`);
  assert(defRe.test(capsSrc),
    `(F3-b-def) ${name} khai ở nhà chung ../query/caps.ts`);
}

// (F3-c) 4 call-site PHẢI đi qua `takeWithWarn` (không `withTimeoutFallback`
// trực tiếp cho findMany).
//
// §HF-3 (28/08) · khai báo helper nay ở `../query/take-with-warn.ts`; consumer
// import lại. Đếm caller trong fetch-data.ts (không có định nghĩa nội bộ).
const totalTakeWithWarn = (fetchCode.match(/\btakeWithWarn\s*</g) || []).length;
const defTakeWithWarnInCockpit = (fetchCode.match(/\bfunction\s+takeWithWarn\s*</g) || []).length;
const takeWithWarnCallersInCockpit = totalTakeWithWarn - defTakeWithWarnInCockpit;
assert(defTakeWithWarnInCockpit === 0,
  `(F3-c) cockpit/fetch-data.ts KHÔNG khai lại takeWithWarn (dời sang ../query) — thấy ${defTakeWithWarnInCockpit}`);
const defTakeWithWarnInTww = (twwSrc.match(/\bfunction\s+takeWithWarn\s*</g) || []).length;
assert(defTakeWithWarnInTww === 1,
  `(F3-c) đúng 1 khai báo \`function takeWithWarn<…>\` ở ../query/take-with-warn.ts — thấy ${defTakeWithWarnInTww}`);
assert(takeWithWarnCallersInCockpit === 4,
  `(F3-c) đúng 4 chỗ GỌI takeWithWarn<…>(…) trong cockpit/fetch-data.ts — thấy ${takeWithWarnCallersInCockpit}`);

// (F3-d) Mỗi label PHẢI có đúng 1 caller (đối xứng debug log). Chấp nhận
// dấu `.` trong label như `computeInv1Flag.unresolved`.
const labelPattern = /takeWithWarn<[^>]+>\(\s*['"]([\w.]+)['"]\s*,/g;
const labels = [...fetchCode.matchAll(labelPattern)].map((m) => m[1]);
const expectedLabels = ['loadCidsOfRefs', 'loadCommission', 'computeInv1Flag.unresolved', 'workspaceSummary.cids'];
for (const lbl of expectedLabels) {
  const n = labels.filter((l) => l === lbl).length;
  assert(n === 1, `(F3-d) có đúng 1 caller takeWithWarn label='${lbl}' — thấy ${n}`);
}

console.log(`\n→ cockpit-f-axis-guard: ${pass} pass, ${fail} fail`);
