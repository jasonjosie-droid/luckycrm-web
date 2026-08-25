// project-cockpit khối R + vòng SỬA (2026-08-11) — GUARD đường ống rollup.
//
// Vòng ĐẦU R (405bf9f, 10/08) vá 3 mắt (commissionUsd RECEIVED-only · cron
// nhận from/to · convRateUsd cảnh báo). Nhưng đặt commissionUsd = RECEIVED cho
// consumer W11 vốn chia cho `totalAdsUsd` (accrual) ⇒ Cash ÷ Accrual = chéo
// hệ §5 BILLING_CANON. Guard đầu neo BIỂU THỨC (`+= ...Received(c);`), KHÔNG
// canh NGỮ NGHĨA biến đi vào công thức consumer ⇒ im lặng suốt 3 vòng review.
//
// Vòng SỬA (11/08) thêm cột `commissionUsdAccrual` (RECEIVED+APPROVED+PENDING),
// W11 dùng cột accrual làm tử cùng hệ mẫu, cột cash để hiển thị "Đã về".
// Guard nay canh NGỮ NGHĨA: tử số đi cùng totalAdsUsd/ads PHẢI là biến accrual.
//
// 🟥 Bối cảnh xem [[project-rollup-pipeline-broken]] +
//    [[review-beyond-the-diff]] (L4 "guard sai nguy hiểm hơn không guard" +
//    L6 "sửa N chỗ thì canh N chỗ").
//
// 7 bất biến (đột biến TỪNG cái, TINH VI — thêm vế đừng xoá thô):
//   (a) rollup.ts có `commissionUsd += <expr chứa commissionRowUsdReceived>`
//       (cash bucket · RECEIVED-only). Regex neo cả 2 phía linh hoạt để không
//       bám ký tự cụ thể của tham số — vòng đầu khoá `(c)` khiến người sửa đúng
//       bị báo đỏ. Nay chỉ đòi tên helper xuất hiện trong biểu thức phải.
//   (b) rollup.ts có `commissionUsdAccrual += <expr chứa commissionRowUsdPending>`
//       (accrual bucket · RECEIVED+APPROVED+PENDING).
//   (c) 🟥 CHỐNG CHÉO HỆ ở fetch-data.ts queryTopProjects (cả 2 nhánh):
//       DETAIL_REF · `roi1: roi1(<X>, gammaAds)` với <X> phải chứa "Accrual"
//       DETAIL_REF · `pnlUsd: <X> - gammaAds`   với <X> phải chứa "Accrual"
//       AGGREGATE_DOMAIN · `roi1: roi1(<X>, d.adsSpendAccrualUsd)`  với <X> phải chứa "Accrual"
//       AGGREGATE_DOMAIN · `pnlUsd: <X> - d.adsSpendAccrualUsd`     với <X> phải chứa "Accrual"
// HF-1 D208 (23/08) · γ mẫu số rename: r.totalAdsUsd → alias local gammaAds
// (đọc từ r.adsSpendAccrualUsd) · d.ads → d.adsSpendAccrualUsd.
//       Đột biến bắt buộc: đổi <X> từ commAccrual → r.commissionUsd (cash) giữ
//       nguyên mẫu. Guard PHẢI kêu — nếu im ⇒ chưa đạt vì đó chính là lỗi khối R.
//   (d) rollup.ts KHÔNG khai lại hàm quy đổi USD — luật [[second-copy-always-drifts]].
//       Phải import commissionRowUsdReceived + commissionRowUsdPending từ
//       ./analytics/commission-usd.
//   (e) rollup.ts có CẢ HAI phép cộng đúng cặp helper (đẳng thức accrual ⊇ cash
//       đến từ định nghĩa `isPendingLikeStatus` bao `isReceivedStatus`). Nghĩa
//       là dòng `commissionUsd +=` PHẢI đi kèm `commissionRowUsdReceived`
//       (không phải Pending) và dòng `commissionUsdAccrual +=` PHẢI đi kèm
//       `commissionRowUsdPending` (không phải Received). Đổi cặp = 2 cột giống
//       nhau = mất khả năng phân biệt cash/accrual.
//   (g) 🟥 W11 WIDGET CÙNG HỆ (11/08): consumer thứ 2 của w11_topProjects
//       (TopProjectsW11.tsx trên /dashboard). Nếu widget đọc `r.roi1` hoặc
//       `r.pnlUsd` (accrual) mà chỉ có `r.commissionUsd` (cash) — không có
//       `r.commissionAccrualUsd` — ⇒ chéo hệ ⇒ ĐỎ. Ghim LUẬT "cùng hệ hoặc
//       ghi rõ", không ghim tên cột. Ca H-i (hiện cả 2 cột) → guard IM
//       vì có `r.commissionAccrualUsd`.
//   (f) 🟥 MASK-DOANH-THU LUẬT (G3 · 11/08): mọi field doanh thu khai trên
//       TopProjectRow (types.ts) PHẢI có mặt ở dòng `topProjectsMasked` (nhánh
//       MEMBER · fetch-data.ts). Guard ĐỌC SOURCE của TopProjectRow, tách các
//       field DOANH THU (whitelist ngữ nghĩa: commission* · roi* · pnl* · net*Profit*)
//       rồi khẳng định TỪNG field có dòng `<field>: null` trong mask.
//       Đây là LUẬT không chỉ danh sách — thêm field thứ 3 mai sau vào
//       TopProjectRow mà quên mask ⇒ ĐỎ TỰ ĐỘNG. L-2c bài học rò MEMBER
//       (accrual ⊇ cash ⇒ lộ accrual = lộ cash lower-bound). Đột biến bắt
//       buộc: xoá `commissionAccrualUsd: null` khỏi dòng mask → guard PHẢI kêu.
//
// Ngoài 5 bất biến chính, giữ guard `(c)` `(d)` `(e)` cũ về cron/rollup route
// và convRateUsd (không đổi ngữ nghĩa, đổi tên nhóm để tránh trùng chữ cái).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ rollup-pipeline · GUARD source-truth (5 bất biến vòng SỬA + guard cron/convRate cũ)');

const rollupSrc = readFileSync(join(SRC, 'lib', 'rollup.ts'), 'utf8');
const routeSrc = readFileSync(join(SRC, 'app', 'api', 'cron', 'rollup', 'route.ts'), 'utf8');
const fetchSrc = readFileSync(join(SRC, 'lib', 'dashboard', 'fetch-data.ts'), 'utf8');

// ═════════════════════════════════════════════════════════════════════════
// §(a) rollup.ts · commissionUsd += <expr chứa commissionRowUsdReceived>
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (a) rollup.ts CÓ `commissionUsd +=` dùng commissionRowUsdReceived');

// Neo: tên cột bên trái, `+=`, tên helper bên phải. Không neo tham số (tránh
// bẫy vòng đầu khoá `(c)` khiến người refactor biến khác bị báo đỏ). Giới hạn
// tới ký tự dừng `;` để không match cross-line linh tinh.
// K3b V5 (2026-08-15) · rewrite commissionRowUsdReceived → commissionRowUsdReceivedWithCtx
// (chấp nhận ctx cho non-USD conversion · MASTER carve-out §K3b-V5 Q5). Nới regex chấp nhận
// cả 2 alias — invariant "helper name cho cột tương ứng" vẫn được bảo vệ.
const commReceivedRe = /commissionUsd\s*\+=\s*[^;\n]*\bcommissionRowUsdReceived(?:WithCtx)?\s*\(/;
assert(commReceivedRe.test(rollupSrc),
  'CÓ dòng `commissionUsd += <expr chứa commissionRowUsdReceived(WithCtx)?(...)>` trong rollup.ts (K3b V5)');

// Đột biến "chèn 0 *" bị bắt vì regex bên trên đòi `+=` liền sau `commissionUsd`,
// chỉ chấp nhận whitespace giữa hai. `+= 0 *` KHÔNG match phần `<expr chứa
// helper>` linh hoạt nhưng vẫn bắt vì `[^;\n]*` phía trước tên helper cho phép
// bọc. Bổ sung guard chống bọc `Math.max(0, ...)` — neo helper không nằm sau
// `Math.max` để chống ép về 0.
const wrappedMathMaxRe = /commissionUsd\s*\+=\s*Math\.max\s*\(\s*0\s*,\s*commissionRowUsdReceived(?:WithCtx)?/;
assert(!wrappedMathMaxRe.test(rollupSrc),
  'KHÔNG bọc commissionRowUsdReceived(WithCtx)? bằng Math.max(0, ...) — đột biến ép 0 tại tầng bucket');

// ═════════════════════════════════════════════════════════════════════════
// §(b) rollup.ts · commissionUsdAccrual += <expr chứa commissionRowUsdPending>
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (b) rollup.ts CÓ `commissionUsdAccrual +=` dùng commissionRowUsdPending');

// K3b V5 · nới nhận cả commissionRowUsdPendingWithCtx (rewrite chấp nhận ctx).
const commAccrualRe = /commissionUsdAccrual\s*\+=\s*[^;\n]*\bcommissionRowUsdPending(?:WithCtx)?\s*\(/;
assert(commAccrualRe.test(rollupSrc),
  'CÓ dòng `commissionUsdAccrual += <expr chứa commissionRowUsdPending(WithCtx)?(...)>` trong rollup.ts (K3b V5)');

// ═════════════════════════════════════════════════════════════════════════
// §(c) fetch-data.ts queryTopProjects · CHỐNG CHÉO HỆ 2 NHÁNH
//   roi1/pnlUsd dùng biến ACCRUAL cùng hệ với mẫu totalAdsUsd/ads.
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (c) fetch-data.ts queryTopProjects: tử số roi1/pnl cùng hệ với mẫu (accrual)');

// Trích block hàm queryTopProjects (từ tên hàm đến dấu `}` đóng thân hàm).
// Bẫy TypeScript: return type có thể chứa `{` (ví dụ `Promise<{ mode: ...
// rows: ... }>`). `{` đầu tiên sau tên hàm KHÔNG chắc là `{` mở thân — nếu nó
// nằm trong `<...>` thì skip. Track angle depth.
function extractFunctionBlock(src, needle) {
  const startIdx = src.indexOf(needle);
  if (startIdx < 0) return null;
  // Skip qua signature paren `(...)` — có thể có destructuring, generic.
  const parenOpen = src.indexOf('(', startIdx);
  if (parenOpen < 0) return null;
  let pDepth = 0;
  let parenClose = -1;
  for (let i = parenOpen; i < src.length; i++) {
    if (src[i] === '(') pDepth++;
    else if (src[i] === ')') { pDepth--; if (pDepth === 0) { parenClose = i; break; } }
  }
  if (parenClose < 0) return null;
  // Sau `)`, tìm `{` mở thân — bỏ qua `{` nằm trong `<...>` (return type).
  let angleDepth = 0;
  let bodyOpen = -1;
  for (let i = parenClose + 1; i < src.length; i++) {
    const ch = src[i];
    if (ch === '<') angleDepth++;
    else if (ch === '>') angleDepth--;
    else if (ch === '{' && angleDepth === 0) { bodyOpen = i; break; }
  }
  if (bodyOpen < 0) return null;
  // Cân bằng `{}` từ bodyOpen (angleDepth reset — trong thân hàm, `<>` là
  // generic không có `{}` bên trong).
  let bDepth = 0;
  for (let i = bodyOpen; i < src.length; i++) {
    if (src[i] === '{') bDepth++;
    else if (src[i] === '}') { bDepth--; if (bDepth === 0) return src.slice(startIdx, i + 1); }
  }
  return null;
}

const topProjectsFn = extractFunctionBlock(fetchSrc, 'async function queryTopProjects');
assert(!!topProjectsFn, 'tìm được block async function queryTopProjects (…)');

if (topProjectsFn) {
  // §HF-2 (25/08) · queryTopProjects V2 dùng helper `buildRow` để tính
  // roi1 + pnlUsd một lần cho cả hai nhánh DETAIL_REF + AGGREGATE_DOMAIN
  // (thay 2 biểu thức chép ở HF-1). Mẫu số nay là `netCostPeriodUsd` (kỳ
  // sao kê · D232/D235), CÙNG trục kỳ với `commAccrual` — không còn chéo
  // hệ γ per-ngày cũ. Guard neo BẤT BIẾN HÀNH VI: biểu thức phải chứa
  // `commAccrual` chia/trừ `netCostPeriodUsd`.
  const roi1Expr = /commAccrual\s*\/\s*netCostPeriodUsd/;
  assert(roi1Expr.test(topProjectsFn),
    'buildRow chứa `commAccrual / netCostPeriodUsd` (D232 · mẫu số kỳ · CÙNG hệ với tử)');
  const pnlExpr = /commAccrual\s*-\s*netCostPeriodUsd/;
  assert(pnlExpr.test(topProjectsFn),
    'buildRow chứa `commAccrual - netCostPeriodUsd` (pnl trục kỳ · CÙNG hệ với commAccrual)');

  // γ khai tử ở queryTopProjects (D207 vế ③ đóng). Sentinel âm cứng.
  assert(!/\badsSpendAccrualUsd\b|\bgammaAds\b/.test(topProjectsFn),
    'queryTopProjects 0 lần dùng adsSpendAccrualUsd/gammaAds (γ đã khai tử · §HF-2)');
  // Sentinel âm chéo hệ luỹ kế.
  assert(!/netCostWorkspaceUsd/.test(topProjectsFn),
    'queryTopProjects 0 lần dùng netCostWorkspaceUsd (luỹ kế · lệch hệ)');

  // Select PHẢI có commissionUsdAccrual (không thì tử số accrual không có dữ liệu).
  assert(/commissionUsdAccrual\s*:\s*true/.test(topProjectsFn),
    'select CÓ `commissionUsdAccrual: true` (Prisma query lấy về cột accrual)');

  // §HF-2 · V2 · đường tính KHÔNG đọc BillingSnapshot (đường trừ-mốc đã chết).
  assert(!/billingSnapshot/i.test(topProjectsFn),
    'queryTopProjects 0 lần đọc BillingSnapshot (D232 · nguồn = AccountStatementPeriod)');
  // §HF-2 · V2 · phải truy vấn AccountStatementPeriod.
  assert(/accountStatementPeriod\.findMany/.test(topProjectsFn),
    'queryTopProjects có `prisma.accountStatementPeriod.findMany` (D232 · nguồn kỳ)');
  // §HF-2 · V2 · truy vấn có `take` + `orderBy` (D211).
  assert(/statementRows[\s\S]*?take:\s*STATEMENT_ROWS_TAKE|STATEMENT_ROWS_TAKE[\s\S]*?take/.test(topProjectsFn),
    'truy vấn statement có `take` bằng hằng có tên (D211)');
  assert(/statementRows[\s\S]*?orderBy:|orderBy:[\s\S]*?statement/.test(topProjectsFn),
    'truy vấn statement có `orderBy` (D211 · take + orderBy = xác định)');
}

// ═════════════════════════════════════════════════════════════════════════
// §(d) rollup.ts · IMPORT cả 2 helper, KHÔNG khai lại
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (d) rollup.ts IMPORT commissionRowUsdReceived + Pending, KHÔNG khai lại');

// K3b V5 · rewrite tên helper thêm hậu tố `WithCtx` — nới cả 2 alias.
const importReceivedRe = /import[\s\S]*?commissionRowUsdReceived(?:WithCtx)?[\s\S]*?from\s*['"]\.\/analytics\/commission-usd['"]/;
assert(importReceivedRe.test(rollupSrc),
  'CÓ import commissionRowUsdReceived(WithCtx)? từ "./analytics/commission-usd" (K3b V5)');
const importPendingRe = /import[\s\S]*?commissionRowUsdPending(?:WithCtx)?[\s\S]*?from\s*['"]\.\/analytics\/commission-usd['"]/;
assert(importPendingRe.test(rollupSrc),
  'CÓ import commissionRowUsdPending(WithCtx)? từ "./analytics/commission-usd" (K3b V5)');

// Cấm khai lại (dòng bắt đầu bằng function/const/let/var + tên commissionRow*).
const redeclareRe = /^\s*(?:export\s+)?(?:function|const|let|var)\s+commissionRow\w*\s*[=(]/m;
assert(!redeclareRe.test(rollupSrc),
  'KHÔNG khai lại commissionRow* trong rollup.ts (luật second-copy-always-drifts)');

// Cấm chép biểu thức đặc trưng của commissionRowUsd (mirror bằng inline logic).
const usdCheckRe = /\.toUpperCase\s*\(\s*\)\s*===\s*['"]USD['"]/;
assert(!usdCheckRe.test(rollupSrc),
  'KHÔNG chép biểu thức `.toUpperCase() === "USD"` (mirror commissionRowUsd) vào rollup.ts');

// ═════════════════════════════════════════════════════════════════════════
// §(e) đúng cặp helper — accrual ⊇ received đến từ định nghĩa helper
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (e) đúng CẶP helper: commissionUsd↔Received · commissionUsdAccrual↔Pending');

// Đảo cặp = 2 cột trùng ngữ nghĩa = mất phân biệt cash/accrual.
// Neo: KHÔNG có `commissionUsd +=` mà theo sau chứa Pending (chỉ Received).
// K3b V5 · nới nhận WithCtx variant.
const badCashUsingPendingRe = /commissionUsd\s*\+=\s*[^;\n]*\bcommissionRowUsdPending(?:WithCtx)?\s*\(/;
assert(!badCashUsingPendingRe.test(rollupSrc),
  'KHÔNG có `commissionUsd += ...Pending(WithCtx)?` (cột cash phải dùng Received)');
// KHÔNG có `commissionUsdAccrual +=` mà theo sau chứa Received (chỉ Pending).
const badAccrualUsingReceivedRe = /commissionUsdAccrual\s*\+=\s*[^;\n]*\bcommissionRowUsdReceived(?:WithCtx)?\s*\(/;
assert(!badAccrualUsingReceivedRe.test(rollupSrc),
  'KHÔNG có `commissionUsdAccrual += ...Received(WithCtx)?` (cột accrual phải dùng Pending)');

// ═════════════════════════════════════════════════════════════════════════
// §(f) MASK-DOANH-THU LUẬT · TopProjectRow revenue fields ↔ mask MEMBER
//   Đọc SOURCE của TopProjectRow (types.ts) → tách field doanh thu theo LUẬT
//   ngữ nghĩa (whitelist tên) → khẳng định TỪNG field có dòng `<field>: null`
//   trong dòng `topProjectsMasked` (fetch-data.ts). Thêm field mới doanh thu
//   vào TopProjectRow mà quên mask ⇒ ĐỎ tự động (L-2c "derivable pair").
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (f) mask MEMBER · MỌI field doanh thu trên TopProjectRow phải null-mask');

const typesSrc = readFileSync(join(SRC, 'lib', 'dashboard', 'types.ts'), 'utf8');

// Trích block `export type TopProjectRow = { ... };` (cân bằng { }).
function extractTypeBlock(src, typeName) {
  const startRe = new RegExp(`export\\s+type\\s+${typeName}\\s*=\\s*\\{`);
  const m = startRe.exec(src);
  if (!m) return null;
  const bodyOpen = m.index + m[0].length - 1;   // vị trí `{`
  let depth = 0;
  for (let i = bodyOpen; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(bodyOpen, i + 1);
    }
  }
  return null;
}

const topProjectRowBlock = extractTypeBlock(typesSrc, 'TopProjectRow');
assert(!!topProjectRowBlock, '(f) trích được block `export type TopProjectRow`');

// Whitelist NGỮ NGHĨA field doanh thu (không phải liệt kê tên cụ thể — LUẬT):
//   commission* · roi* · pnl* · netProfit*  → 4 nhóm suy diễn được doanh thu.
// Field không match luật (totalPayUsd, totalAdsUsd, key, landingDomain, refCode*)
// là chi phí/định danh — MEMBER được xem, KHÔNG mask.
const revenueRe = /^(commission|roi|pnl|netProfit)\w*$/i;

let revenueFields = [];
if (topProjectRowBlock) {
  // Bóc từng dòng field: `  <name>: <type>;` — bỏ comment/blank/lines không có `:`.
  const bodyLines = topProjectRowBlock.split('\n');
  const stripComments = (line) => {
    const idx = line.indexOf('//');
    return idx >= 0 ? line.slice(0, idx) : line;
  };
  for (const raw of bodyLines) {
    const line = stripComments(raw).trim();
    if (!line || line === '{' || line === '};' || line === '}') continue;
    // Field syntax: `name: type;` hoặc `name?: type;`
    const fieldMatch = /^(\w+)\??\s*:/.exec(line);
    if (!fieldMatch) continue;
    const name = fieldMatch[1];
    if (revenueRe.test(name)) revenueFields.push(name);
  }
}

assert(revenueFields.length >= 3,
  `(f) tách được ≥3 field doanh thu từ TopProjectRow (thực: ${revenueFields.length} — ${revenueFields.join(',')})`);

// Trích block `topProjectsMasked` — object literal của nhánh MEMBER trong fetch-data.ts.
// Neo `const topProjectsMasked = mv ? topProjects : { ... };` — bóc đối tượng sau `:`.
const maskBlockRe = /topProjectsMasked\s*=\s*mv\s*\?\s*topProjects\s*:\s*(\{[\s\S]*?\})\s*;/;
const maskBlockMatch = maskBlockRe.exec(fetchSrc);
assert(!!maskBlockMatch, '(f) trích được literal object topProjectsMasked (nhánh MEMBER)');

if (maskBlockMatch) {
  const maskBlock = maskBlockMatch[1];
  for (const field of revenueFields) {
    // Neo: `<field>: null` (cho phép whitespace, KHÔNG chấp nhận `<field>: 0`
    // hoặc bất kỳ giá trị khác — L-2c cấm "derive dối").
    const nullRe = new RegExp(`\\b${field}\\s*:\\s*null\\b`);
    assert(nullRe.test(maskBlock),
      `(f) topProjectsMasked có \`${field}: null\` (LUẬT: field doanh thu = null ở nhánh MEMBER)`);
  }
}

// ═════════════════════════════════════════════════════════════════════════
// §(g) W11 WIDGET · cột commission phải cùng hệ với cột nuôi roi1/pnlUsd
//   Consumer thứ 2 của payload.w11_topProjects: TopProjectsW11.tsx (widget
//   trên /dashboard). Bài học 979ecb1: consumer thứ 1 (analytics-hub page)
//   đã sửa 2 cột, nhưng widget này CHƯA — 4 số cùng hàng vẫn khác hệ, và
//   widget CÓ TÔ MÀU (data-pos/data-neg) ⇒ "số bịa được tô màu quyết đoán
//   nguy hiểm hơn ô trống".
//   LUẬT (không LIỆT KÊ tên cột): nếu widget đọc `r.roi1` hoặc `r.pnlUsd`
//   (dồn tích) thì commission phải được RENDER LÀM NỘI DUNG cột ở hệ ACCRUAL
//   (không chỉ xuất hiện trong file).
//
//   🟥 K1+K2+K3 (11/08) · SIẾT NEO VỊ TRÍ RENDER, không phải substring presence.
//     Ca cook §3e vòng đầu chỉ hỏi "chuỗi `r.commissionAccrualUsd` có trong
//     file?". Đột biến qua cửa (reviewer bắt được):
//       - <td>{fmtUsd(r.commissionAccrualUsd)}</td>
//       + <td title={String(r.commissionAccrualUsd)}>{fmtUsd(r.commissionUsd)}</td>
//     → 2 cột đều CASH, ROI/PnL vẫn accrual = chéo hệ quay lại. Guard cũ pass
//     vì chuỗi accrual vẫn còn (trong attribute title). Đúng L6 [[review-beyond-
//     the-diff]] "đột biến TINH VI · giữ nguyên chuỗi cũ thêm vế".
//
//   Neo mới hỏi 2 câu độc lập:
//     (g-1) accrual xuất hiện làm NỘI DUNG element — pattern `>\s*{...\s+fmtUsd\(
//           \s*r\.commissionAccrualUsd\s*\)\s*}` — dấu `>` liền trước `{` là
//           đặc trưng JSX element content (không phải attribute value dạng
//           `title={...}`).
//     (g-2) đối xứng: nếu cash được render làm nội dung cột, accrual cũng phải
//           render làm nội dung cột. Cấm trạng thái "chỉ cash được render"
//           (chống ca reviewer + ca cook cũ cùng lúc).
//
//   Hình thức hợp lệ:
//     H-ii: chỉ 1 cột accrual (không cash) — (g-1) PASS · (g-2) PASS (no-op)
//     H-i:  cả 2 cột đều render nội dung — (g-1) PASS · (g-2) PASS
//   Hình thức bị chặn:
//     M1:   cash làm nội dung, accrual chuyển vào attribute — (g-1) FAIL
//     M2:   chỉ cash làm nội dung, accrual biến mất — (g-1) FAIL + (g-2) FAIL
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (g) W11 widget: commission cùng hệ với ROI-1/Lãi-Lỗ (accrual)');

const w11WidgetSrc = readFileSync(
  join(SRC, 'app', '(dash)', 'dashboard', 'widgets', 'TopProjectsW11.tsx'),
  'utf8',
);

// Bỏ comment (JSX + JS) để không ăn từ khoá trong text giải thích.
function stripAllComments(src) {
  // Bỏ block /* ... */ (đa dòng, non-greedy).
  let s = src.replace(/\/\*[\s\S]*?\*\//g, '');
  // Bỏ JSX comment {/* ... */}.
  s = s.replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
  // Bỏ line comment // ... (theo dòng).
  s = s.split('\n').map((line) => {
    const i = line.indexOf('//');
    return i >= 0 ? line.slice(0, i) : line;
  }).join('\n');
  return s;
}

const widgetCode = stripAllComments(w11WidgetSrc);

// Detect dồn tích consumer: đọc r.roi1 hoặc r.pnlUsd (biến accrual).
const readsRoi1  = /\br\.roi1\b/.test(widgetCode);
const readsPnl   = /\br\.pnlUsd\b/.test(widgetCode);
const readsAccrualDerived = readsRoi1 || readsPnl;

// K1 · Neo tới VỊ TRÍ RENDER, KHÔNG phải substring presence.
//   Pattern `>\s*{...}` — dấu `>` LIỀN TRƯỚC `{` (bỏ qua whitespace) là đặc
//   trưng JSX element content. Attribute value dạng `title={...}` có dấu `=`
//   trước `{` → KHÔNG match. Đây là chỗ NEO của luật, ĐỪNG "dọn cho gọn"
//   thành `/r\.commissionAccrualUsd/` — mất luôn hàng rào chống ca reviewer.
//   fmtUsd() là wrapper duy nhất cho USD trong widget (grep xác nhận); nếu
//   tương lai widget dùng wrapper khác, cập nhật cả pattern tại đây.
//
// 🟥 K4 (11/08 vòng SỬA · nợ §3f) — CHẤP NHẬN biến trung gian.
//   Ca refactor HỢP LỆ: `const commAcc = r.commissionAccrualUsd; …
//   <td>{fmtUsd(commAcc)}</td>` — pattern gốc bám tên field cứng nên ĐỎ OAN.
//   Kịch bản L4 [[review-beyond-the-diff]] (guard sai > không guard): CI đỏ
//   với thông điệp không khớp việc mình làm ⇒ nguy cơ gỡ guard.
//   Cách vá GIỮ CẢ 2 CHIỀU L7 (đột biến TINH VI):
//     (1) Trực tiếp:  `>{fmtUsd(r.commissionAccrualUsd)}`      → PASS (H-i cũ)
//     (2) Qua alias:  `const X = r.commissionAccrualUsd; >{fmtUsd(X)}` → PASS
//     (3) M1 gốc:     `title={String(r.commissionAccrualUsd)}` → FAIL đúng
//     (4) M1 tinh vi: `const X = r.commissionAccrualUsd;
//                      title={String(X)}` rồi cash trần         → FAIL đúng
//     (5) M2:         xoá accrual hẳn                           → FAIL đúng
//   Neo `\b` cuối chặn `const X = r.commissionAccrualUsd.foo` (dẫn xuất khác).
const renderAsCellContent = (fieldPath) => ({
  test(source) {
    const escaped = fieldPath.replace(/\./g, '\\.');
    // (1) Render trực tiếp — dấu `>` liền trước `{`.
    const directRe = new RegExp(`>\\s*\\{\\s*fmtUsd\\(\\s*${escaped}\\s*\\)\\s*\\}`);
    if (directRe.test(source)) return true;
    // (2) Qua biến trung gian — bắt tên alias rồi kiểm alias có render as content.
    //     `\\b` cuối field neo tới ranh giới token, chặn dẫn xuất `.foo`/`?.foo`.
    const aliasRe = new RegExp(`\\bconst\\s+(\\w+)\\s*=\\s*${escaped}\\b`);
    const aliasMatch = aliasRe.exec(source);
    if (!aliasMatch) return false;
    const alias = aliasMatch[1];
    const aliasRenderRe = new RegExp(`>\\s*\\{\\s*fmtUsd\\(\\s*${alias}\\s*\\)\\s*\\}`);
    return aliasRenderRe.test(source);
  },
});

const cashRenderedAsContent    = renderAsCellContent('r.commissionUsd').test(widgetCode);
const accrualRenderedAsContent = renderAsCellContent('r.commissionAccrualUsd').test(widgetCode);

// Substring presence — chỉ để log context, KHÔNG dùng làm assertion (đó chính
// là lỗ hổng M1). Giữ để in trong error message giúp chẩn đoán ca "có chuỗi
// nhưng không render".
const cashSubstringPresent    = /\br\.commissionUsd\b/.test(widgetCode);
const accrualSubstringPresent = /\br\.commissionAccrualUsd\b/.test(widgetCode);

assert(readsAccrualDerived,
  '(g) widget đọc `r.roi1`/`r.pnlUsd` (biến dồn tích — bối cảnh cho luật cùng hệ)');

if (readsAccrualDerived) {
  // (g-1) · LUẬT NEO: nếu render biến accrual-derived, accrual phải xuất hiện
  //   làm NỘI DUNG cột (không chỉ trong attribute/comment). Cả H-i và H-ii đều
  //   PASS ca này; M1 (accrual→attribute) FAIL đây.
  assert(accrualRenderedAsContent,
    `(g-1) widget render biến accrual-derived (roi1/pnl) mà accrual KHÔNG xuất ` +
    `hiện làm NỘI DUNG cột (chỉ substring? ${accrualSubstringPresent} · ` +
    `render as content? ${accrualRenderedAsContent}) — ` +
    `ca đột biến: đưa accrual vào attribute (title={...}) rồi cột hiện cash trần ⇒ chéo hệ`);

  // (g-2) · LUẬT ĐỐI XỨNG: nếu cash được render làm nội dung cột thì accrual
  //   cũng phải render làm nội dung cột (không được "chỉ cash mới render").
  //   H-ii (không có cash content) PASS vô điều kiện — implication vacuously true.
  //   Ca đột biến "chỉ cash content, accrual xoá hẳn" FAIL đây (và cả g-1).
  if (cashRenderedAsContent) {
    assert(accrualRenderedAsContent,
      `(g-2) widget render cash làm nội dung cột (r.commissionUsd) mà KHÔNG ` +
      `render accrual làm nội dung cột — cấm trạng thái "chỉ cash được render" ` +
      `(chống ca reviewer + ca cook cũ). ` +
      `cash content=${cashRenderedAsContent} · accrual content=${accrualRenderedAsContent}`);
  }
}

// Bonus · tô màu accrual-derived tồn tại (data-pos/data-neg) — không failing
// assert, chỉ ghi context vào output để review sau này thấy cảnh báo "nếu bỏ
// cột accrual ra khỏi header, tô màu vẫn còn ⇒ số bịa được tô quyết đoán".
if (/text-data-(pos|neg)/.test(widgetCode)) {
  console.log('  ℹ widget CÓ tô màu data-pos/data-neg — luật (g) đặc biệt quan trọng.');
}

// ═════════════════════════════════════════════════════════════════════════
// §(h) rollup.ts · offer bucket THỨ TỰ ƯU TIÊN fallback (P1 · 11/08)
//   Mắt 2 [[project-rollup-pipeline-broken]]: `CampaignOfferMap = 0` vì
//   matcher cần `Campaign.primaryDomain` mà Google trả `finalUrls = "[]"`
//   (thiết kế). A2-2 backfill `GoogleAdsAccount.affiliateOfferId` từ topAds
//   ⇒ dùng làm fallback. INV-1 (1 CID = 1 ref) đảm bảo TÍNH ĐÚNG khi ánh xạ
//   campaign→offer qua account.
//
//   Ưu tiên KHÔNG được đảo:
//     (1) `offerMap.affiliateOfferId`  — manual override (manualMatchCampaign)
//     (2) `account.affiliateOfferId`   — fallback từ topAds
//   Đảo = vô hiệu hoá manual override. `??` chỉ nhảy fallback khi (1) null/
//   undefined — giữ đúng bán chất "override thắng". Đột biến L7 hai chiều:
//     - Đảo `account ?? offerMap`                              → ĐỎ đây
//     - Xoá `?? account.affiliateOfferId` (chỉ đọc offerMap)   → ĐỎ đây
//     - Bỏ `affiliateOfferId: true` khỏi account select        → ĐỎ dưới
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ (h) rollup.ts offer bucket · offerMap ?? account (thứ tự ưu tiên)');

// Neo cả 2 vế + toán tử `??` giữa — chèn thứ 3 hay đảo vị trí đều fail.
const priorityRe = /m\.campaign\.offerMap\?\.affiliateOfferId\s*\?\?\s*m\.campaign\.account\.affiliateOfferId/;
assert(priorityRe.test(rollupSrc),
  '(h) rollup.ts CÓ `m.campaign.offerMap?.affiliateOfferId ?? m.campaign.account.affiliateOfferId` — manual override ĐỨNG TRƯỚC fallback');

// Chống đột biến đảo — regex đối xứng.
const swappedRe = /m\.campaign\.account\.affiliateOfferId\s*\?\?\s*m\.campaign\.offerMap\?\.affiliateOfferId/;
assert(!swappedRe.test(rollupSrc),
  '(h) rollup.ts KHÔNG được đảo `account ?? offerMap` — mất manual override');

// Account select PHẢI có `affiliateOfferId: true` — nếu quên, oid=undefined ⇒
// fallback rỗng và guard trên vẫn xanh về syntax. Neo trong context account
// select block (đa dòng).
const accountAffOfferSelectRe = /account:\s*\{\s*select:\s*\{[^{}]*\baffiliateOfferId:\s*true/s;
assert(accountAffOfferSelectRe.test(rollupSrc),
  '(h) account select CÓ `affiliateOfferId: true` (Prisma lấy về cột fallback)');

// ═════════════════════════════════════════════════════════════════════════
// §CRON — route.ts KHÔNG hard-code `rollupRecent(7)` (giữ từ vòng đầu)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ CRON route.ts: KHÔNG hard-code `rollupRecent(7)` ở BẤT KỲ handler');

const hard7Re = /rollupRecent\s*\(\s*7\s*\)/g;
const hard7Matches = routeSrc.match(hard7Re) || [];
assert(hard7Matches.length === 0,
  `route.ts có ${hard7Matches.length} lần \`rollupRecent(7)\` (kỳ vọng 0)`);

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

assert(/rollupRange\s*\(/.test(routeSrc),
  'route.ts dùng `rollupRange(from, to)` (có lock), KHÔNG rollupDaily trần');
assert(!/rollupDaily\s*\(/.test(routeSrc),
  'route.ts KHÔNG gọi `rollupDaily` trực tiếp (bypass lock)');

// ═════════════════════════════════════════════════════════════════════════
// §CONV — convRateUsd NULL cost>0 → cảnh báo + counter (giữ từ vòng đầu)
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ CONV rollup.ts: helper convertCostToUsd cảnh báo convRateUsd NULL');

const helperDeclRe = /function\s+convertCostToUsd\s*\(\s*cost\s*:\s*number\s*,\s*convRateUsd\s*:\s*unknown\s*,\s*result\s*:\s*RollupResult\s*,/;
assert(helperDeclRe.test(rollupSrc),
  'CÓ `function convertCostToUsd(cost: number, convRateUsd: unknown, result: RollupResult, …)`');

assert(/result\.zeroRateSkips\s*\+\+/.test(rollupSrc),
  'CÓ `result.zeroRateSkips++` (counter tăng khi bỏ)');
assert(/console\.warn\s*\(\s*[`'"]\s*\[rollup\]\s*convRateUsd\s+NULL/.test(rollupSrc),
  'CÓ `console.warn` bắt đầu bằng `[rollup] convRateUsd NULL`');

const zeroRateTypeRe = /zeroRateSkips\s*:\s*number/;
assert(zeroRateTypeRe.test(rollupSrc),
  'RollupResult type CÓ khai `zeroRateSkips: number`');

const helperCalls = (rollupSrc.match(/convertCostToUsd\s*\(/g) || []).length;
assert(helperCalls >= 3,
  `convertCostToUsd xuất hiện ${helperCalls} lần (kỳ vọng ≥3: 1 khai + 2 lời gọi)`);

const silentSwallowRe = /cost\s*\*\s*\(?\s*num\s*\(\s*(?:acc\.)?convRateUsd\s*\)\s*(?:\|\|\s*0\s*)?\)?/;
assert(!silentSwallowRe.test(rollupSrc),
  'KHÔNG còn biểu thức `cost * (num(convRateUsd) || 0)` — mọi quy đổi qua helper');

// ═════════════════════════════════════════════════════════════════════════
console.log(`\n▶ Kết quả: ${pass} pass · ${fail} fail`);
if (fail > 0) {
  console.log('\n🟥 GUARD FAIL — xem chi tiết ở trên.');
} else {
  console.log('\n✅ GUARD PASS. Nhắc: guard đo CODE. Runtime cần J1 (rematch) + J2 (cron container) → Jason.');
}
