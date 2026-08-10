// project-cockpit khối R · GUARD (2026-08-10) — đường ống rollup 4 mắt.
//
// Bối cảnh: xem [[project-rollup-pipeline-broken]]. Trước R:
//   DailyRollup + DailyRollupByOffer RỖNG 0 dòng trên prod ⇒ W8 mất vế chi phí,
//   W11 trống. Nguyên nhân code (thuộc phạm vi khối R, không phải hạ tầng):
//     · mắt 4 · `DailyRollupByOffer.commissionUsd` KHÔNG BAO GIỜ CỘNG (hard-code 0)
//     · mắt 3 · cron/rollup hard-code `rollupRecent(7)` cả POST lẫn GET ⇒ không backfill
//     · mắt 5 · `cost * (num(convRateUsd) || 0)` nuốt NULL âm thầm
//
// Guard này CHỈ ĐO CODE (source-truth), không đo runtime. Runtime cần J1 (rematch)
// + J2 (cron container) mà Jason quyết — nằm ngoài code review flow.
//
// 4 bất biến neo chặt (không dò substring lỏng — bài học L6 [[review-beyond-the-diff]]:
// đột biến TINH VI kiểu thêm vế vào biểu thức phải bị bắt):
//   (a) rollup.ts CÓ dòng đúng `b.commissionUsd += commissionRowUsdReceived(c)` — không
//       chỉ khởi tạo 0 mà thôi. Regex neo cả 2 phía (`b.commissionUsd` bên trái, tên
//       hàm cụ thể bên phải, dấu `;` cuối) để chặn đột biến kiểu chèn hệ số 0 hay
//       bọc Math.max(0, ...).
//   (b) rollup.ts KHÔNG khai lại hàm quy đổi USD — luật [[second-copy-always-drifts]].
//       PHẢI import commissionRowUsdReceived từ ./analytics/commission-usd.
//   (c) cron/rollup/route.ts KHÔNG còn hard-code `rollupRecent(7)` ở BẤT KỲ handler
//       nào (POST hoặc GET). Đột biến "quên sửa 1 handler" (mà chỉ sửa handler
//       kia) phải kêu.
//   (d) rollup.ts có helper cảnh báo khi convRateUsd NULL mà cost > 0 (không nuốt
//       âm thầm). Ba dấu hiệu neo chặt: hàm `convertCostToUsd`, tăng
//       `result.zeroRateSkips`, gọi `console.warn`. Cả 2 vòng bucket (daily +
//       offer) đều gọi qua helper — không mirror console.warn ra nhiều bản.
//
// Nghiệm thu bắt buộc: đột biến TỪNG bất biến bằng cách sửa source THẬT
// (cp backup, sửa, chạy — KHÔNG `git checkout --`, luật hard rule 08/08), dán
// output ĐỎ, revert, dán output XANH. Từng cái, không chỉ cái đầu.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ rollup-pipeline · GUARD source-truth (4 bất biến)');

const rollupSrc = readFileSync(join(SRC, 'lib', 'rollup.ts'), 'utf8');
const routeSrc = readFileSync(join(SRC, 'app', 'api', 'cron', 'rollup', 'route.ts'), 'utf8');

// ═════════════════════════════════════════════════════════════════════════
// §0(a) · rollup.ts CÓ phép cộng commissionUsd — KHÔNG chỉ khởi tạo 0
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (a) rollup.ts CÓ `b.commissionUsd += commissionRowUsdReceived(c)`');

// Neo chặt: bên trái `b.commissionUsd`, dấu +=, gọi ĐÚNG helper (không phải helper
// khác hay wrapper), tham số `c`, dấu ;. Đột biến "chèn 0 *" hay bọc Math.max sẽ
// phá regex vì không match cả biểu thức chính xác.
const commPlusRe = /b\.commissionUsd\s*\+=\s*commissionRowUsdReceived\s*\(\s*c\s*\)\s*;/;
assert(commPlusRe.test(rollupSrc),
  'CÓ đúng dòng `b.commissionUsd += commissionRowUsdReceived(c);` trong rollup.ts');

// Đôi khi bug là "cộng vào 1 vòng nhưng quên vòng kia" — kiểm dailyBuckets có
// commission bucket không (map commissionUsdByWsDate). Neo cả tên map + phép +=.
const commWsMapRe = /b\.commissionUsd\s*\+=\s*usd\b/;
assert(commWsMapRe.test(rollupSrc),
  'CÓ đúng dòng `b.commissionUsd += usd` (commissionUsdByWsDate loop) trong rollup.ts');

// ═════════════════════════════════════════════════════════════════════════
// §0(b) · rollup.ts KHÔNG khai lại hàm quy đổi USD — phải IMPORT
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (b) rollup.ts IMPORT commissionRowUsdReceived, KHÔNG khai lại');

// Phải import từ module chung. Neo path chính xác để đột biến "chép sang file
// khác cùng thư mục rồi import từ đó" bị lộ.
const importRe = /import\s*\{[^}]*\bcommissionRowUsdReceived\b[^}]*\}\s*from\s*['"]\.\/analytics\/commission-usd['"]/;
assert(importRe.test(rollupSrc),
  'CÓ `import { commissionRowUsdReceived } from "./analytics/commission-usd"`');

// Cấm khai lại: không có `function commissionRow*` trong rollup.ts.
// Regex neo `^function\s+` để không lẫn với comment "// commissionRowUsd cũ đã..."
const redeclareRe = /^\s*(?:export\s+)?function\s+commissionRow\w*\s*\(/m;
assert(!redeclareRe.test(rollupSrc),
  'KHÔNG khai lại `function commissionRow*` trong rollup.ts (luật second-copy-always-drifts)');

// Cấm chép luật quy đổi thô: không có `.toUpperCase() === 'USD'` trong rollup.ts
// (biểu thức đặc trưng của commissionRowUsd — chép sang là mirror).
const usdCheckRe = /\.toUpperCase\s*\(\s*\)\s*===\s*['"]USD['"]/;
assert(!usdCheckRe.test(rollupSrc),
  'KHÔNG chép biểu thức `.toUpperCase() === "USD"` (mirror commissionRowUsd) vào rollup.ts');

// ═════════════════════════════════════════════════════════════════════════
// §0(c) · cron/rollup/route.ts KHÔNG hard-code rollupRecent(7)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (c) route.ts KHÔNG hard-code `rollupRecent(7)` ở BẤT KỲ handler');

const hard7Re = /rollupRecent\s*\(\s*7\s*\)/g;
const hard7Matches = routeSrc.match(hard7Re) || [];
assert(hard7Matches.length === 0,
  `route.ts có ${hard7Matches.length} lần \`rollupRecent(7)\` (kỳ vọng 0 — nếu >0 nghĩa là 1 handler quên sửa)`);

// Phải có đường ra cho từng handler: parseInput + runRollup.
// Đột biến "gỡ parseInput ở POST/GET" sẽ khiến POST/GET vô hiệu.
const postHandlerMatch = /export\s+async\s+function\s+POST[\s\S]*?^\}/m.exec(routeSrc);
const getHandlerMatch = /export\s+async\s+function\s+GET[\s\S]*?^\}/m.exec(routeSrc);
assert(!!postHandlerMatch, 'tìm được block POST handler');
assert(!!getHandlerMatch,  'tìm được block GET handler');
if (postHandlerMatch) {
  assert(/parseInput\s*\(\s*req\s*\)/.test(postHandlerMatch[0]),
    'POST handler CÓ gọi `parseInput(req)`');
  assert(/runRollup\s*\(\s*input\s*\)/.test(postHandlerMatch[0]),
    'POST handler CÓ gọi `runRollup(input)`');
}
if (getHandlerMatch) {
  assert(/parseInput\s*\(\s*req\s*\)/.test(getHandlerMatch[0]),
    'GET handler CÓ gọi `parseInput(req)`');
  assert(/runRollup\s*\(\s*input\s*\)/.test(getHandlerMatch[0]),
    'GET handler CÓ gọi `runRollup(input)`');
}

// GIỮ advisory lock — rollupRange gọi withRollupLock, không dùng rollupDaily trần.
assert(/rollupRange\s*\(/.test(routeSrc),
  'route.ts dùng `rollupRange(from, to)` (có lock), KHÔNG rollupDaily trần');
assert(!/rollupDaily\s*\(/.test(routeSrc),
  'route.ts KHÔNG gọi `rollupDaily` trực tiếp (bypass lock)');

// ═════════════════════════════════════════════════════════════════════════
// §0(d) · convRateUsd NULL cost>0 → cảnh báo + counter
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (d) rollup.ts có helper convertCostToUsd cảnh báo convRateUsd NULL');

// Helper phải tồn tại — neo chữ ký chính xác (tránh nhầm với hàm khác).
const helperDeclRe = /function\s+convertCostToUsd\s*\(\s*cost\s*:\s*number\s*,\s*convRateUsd\s*:\s*unknown\s*,\s*result\s*:\s*RollupResult\s*,/;
assert(helperDeclRe.test(rollupSrc),
  'CÓ `function convertCostToUsd(cost: number, convRateUsd: unknown, result: RollupResult, …)`');

// Helper phải tăng counter và console.warn. Cả 2 trong CÙNG 1 file (không mirror).
assert(/result\.zeroRateSkips\s*\+\+/.test(rollupSrc),
  'CÓ `result.zeroRateSkips++` (counter tăng khi bỏ)');
assert(/console\.warn\s*\(\s*[`'"]\s*\[rollup\]\s*convRateUsd\s+NULL/.test(rollupSrc),
  'CÓ `console.warn` bắt đầu bằng `[rollup] convRateUsd NULL`');

// RollupResult TYPE phải khai `zeroRateSkips: number`. Nếu ai đó xoá field khỏi
// type thì `result.zeroRateSkips++` vẫn compile (bất kỳ) nhưng consumer test không
// đọc được — chặn ngay ở đây.
const zeroRateTypeRe = /zeroRateSkips\s*:\s*number/;
assert(zeroRateTypeRe.test(rollupSrc),
  'RollupResult type CÓ khai `zeroRateSkips: number`');

// Cả 2 vòng bucket (dailyBuckets + offerBuckets) phải gọi convertCostToUsd —
// đột biến "quên sửa 1 vòng, giữ `cost * (num(convRateUsd) || 0)` vòng còn lại"
// phải kêu. Neo cả 2 hướng: helper được gọi ≥ 2 lần, VÀ biểu thức cũ bị cấm.
const helperCalls = (rollupSrc.match(/convertCostToUsd\s*\(/g) || []).length;
// >=3 = 1 khai báo (function) + 2 lời gọi (daily + offer). Guard neo 3.
assert(helperCalls >= 3,
  `convertCostToUsd xuất hiện ${helperCalls} lần (kỳ vọng ≥3: 1 khai + 2 lời gọi)`);

// Cấm biểu thức "silent-nuốt-NULL" ở tầng bucket. Regex bắt cả 2 biến thể
// (parenthesized và không), neo `cost * (num(` để không lẫn với dòng comment.
const silentSwallowRe = /cost\s*\*\s*\(?\s*num\s*\(\s*(?:acc\.)?convRateUsd\s*\)\s*(?:\|\|\s*0\s*)?\)?/;
assert(!silentSwallowRe.test(rollupSrc),
  'KHÔNG còn biểu thức `cost * (num(convRateUsd) || 0)` — mọi quy đổi qua helper');

// ═════════════════════════════════════════════════════════════════════════
console.log(`\n▶ Kết quả: ${pass} pass · ${fail} fail`);
if (fail > 0) {
  console.log('\n🟥 GUARD FAIL — xem chi tiết ở trên. Không được merge R block cho tới khi XANH toàn bộ.');
} else {
  console.log('\n✅ GUARD PASS. Nhắc: guard đo CODE. Runtime cần J1 (rematch) + J2 (cron container) → Jason.');
}
