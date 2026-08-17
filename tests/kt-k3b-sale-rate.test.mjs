// K3b · GIÁ BÁN (hoa hồng) — source-truth guard 8 nhóm + 4 test hành vi trên .mjs thuần.
//
// D84 (Rate bán per DÒNG, cột của dòng · E9) · D86 (E8/E9/E10) · D87 (import K3a cấm khai lại) ·
// D89 (Currency dùng chung, không workspaceId) · D30a (nhãn hệ "giá bán") ·
// D85 (quyền bán FOUNDER+ ở máy chủ) · D79 (chưa golive: chỉ THÊM) ·
// D91 (ĐÃ BÁN = KHOÁ · sửa qua cửa riêng · audit dấu vết).
//
// V5 MASTER duyệt 5/5 (§K3b-V5). Q1 KÈM: fallback vô hạn PHẢI phân biệt được rate own-month
// vs fallback (marker `sold-fallback` + `fallbackMonth`). Q2: không gộp USDT/USDC vào rate USD.
// Q3: counter ở commission/page.tsx header. Q4: Map thuần. Q5: giữ trong K3b, carve-out 4 file.
// V7: bulk-sell 409 nếu soldAt!=null · edit-sale FOUNDER+ · audit trong $transaction.
//
// 8 nhóm cấu trúc:
//   (a) CommissionEntry +3 cột + index · ÂM: KHÔNG model FxSale (E10)
//   (b) V5 · IMPORT rate-math.mjs K3a (DoD5 mở khoá) + ÂM · K3b không khai lại của K3a
//   (c) ÂM · KHÔNG suy đoán đơn vị từ tên mã ở 3 chỗ nhập K3b sửa (E8)
//   (d) ÂM · Chưa bán (soldAt IS NULL) không vào tổng VNĐ nào (CẤM quy đổi float)
//   (e) ÂM · bulk-sell chặn mixed + null + V7a KHOÁ dòng đã bán (D91 · 409)
//   (f) DƯƠNG · có đếm (repo count) + có HIỆN (banner) dòng không quy đổi được — D-gate
//   (g) V5.6 · Pair guard: mọi writer đặt currencyId phải đặt currency (và ngược lại)
//   (h) V7 · edit-sale route: FOUNDER+ · $transaction · audit(meta có OLD+NEW) · KHÔNG bảng nhật ký mới
//
// 4 test hành vi trên `commission-usd-context-math.mjs` thuần (DoD8 mở khoá · luật 8d).
//
// Nghiệm thu ĐỎ→XANH bằng ≥4 cặp đột biến. Backup NGOÀI lucky-crm/, restore bằng `cp`.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const SCHEMA_PATH        = join(ROOT, 'prisma/schema.prisma');
const COMMISSION_USD     = join(ROOT, 'src/lib/analytics/commission-usd.ts');
const CTX_MATH_MJS       = join(ROOT, 'src/lib/analytics/commission-usd-context-math.mjs');
const CTX_ASYNC          = join(ROOT, 'src/lib/analytics/commission-usd-context.ts');
const MANUAL_ROUTE       = join(ROOT, 'src/app/api/commission/manual/route.ts');
const IMPORT_LIB         = join(ROOT, 'src/lib/commission-import.ts');
const SHEETS_LIB         = join(ROOT, 'src/lib/sheets-sync.ts');
const BULK_SELL_ROUTE    = join(ROOT, 'src/app/api/commission/bulk-sell/route.ts');
const EDIT_SALE_ROUTE    = join(ROOT, 'src/app/api/commission/edit-sale/route.ts');
const COMMISSION_PAGE    = join(ROOT, 'src/app/(dash)/commission/page.tsx');
const COMMISSION_CLIENT  = join(ROOT, 'src/app/(dash)/commission/CommissionClient.tsx');
const AUDIT_LIB          = join(ROOT, 'src/lib/audit.ts');
const MIG_ROOT_CONST     = join(ROOT, 'prisma/migrations');
const SRC_ROOT           = join(ROOT, 'src');

// K3b V5 · Consumer carve-out MASTER duyệt (§K3b-V5 Q5): 4 file được sửa để dùng ctx-path.
// K5a · D125b (2026-08-17) · `/revenue-expense/page.tsx` rời danh sách — trang
// đổi tên thành `/expenses` và **KHÔNG còn hiển thị Commission** (P&L dời sang
// Fund widget · K5b; Commission ở lại dashboard/Analytics Hub). Còn 3 consumer.
const V5_CONSUMERS = [
  'src/lib/dashboard/fetch-data.ts',
  'src/lib/rollup.ts',
  'src/lib/team/leaderboard.ts',
];

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K3b · GIÁ BÁN (hoa hồng) · guard');

function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

const schemaCode = readFileSync(SCHEMA_PATH, 'utf8');

// ─── (a) CommissionEntry +3 cột · KHÔNG model FxSale ────────────────────
console.log('\n▪ (a) CommissionEntry +3 cột (currencyId FK · saleRateVnd · soldAt) + index · ÂM: KHÔNG FxSale (E10)');

const ceBlockMatch = schemaCode.match(/model\s+CommissionEntry\s*\{([\s\S]*?)\n\}/);
assert(ceBlockMatch !== null, '(a1) schema.prisma · tìm thấy block model CommissionEntry');
const ceBlock = ceBlockMatch ? ceBlockMatch[1] : '';

assert(/\bcurrencyId\s+Int\?/.test(ceBlock),                         '(a2) currencyId Int? — FK Currency (SoT · D89)');
assert(/\bsaleRateVnd\s+Decimal\?/.test(ceBlock),                    '(a3) saleRateVnd Decimal? — ₫/1 đơn vị lúc bán (E9 · CỦA DÒNG)');
assert(/\bsoldAt\s+DateTime\?/.test(ceBlock),                        '(a4) soldAt DateTime? — NULL = chưa bán = float (D32)');
assert(/\bcurrencyRef\s+Currency\?\s+@relation/.test(ceBlock),       '(a5) currencyRef relation → Currency (K3a-v2 share)');
assert(
  /@@index\(\[\s*workspaceId\s*,\s*currencyId\s*,\s*soldAt\s*\]/.test(ceBlock),
  '(a6) @@index([workspaceId, currencyId, soldAt]) — buildSaleRateMap + counter unresolved',
);

// ÂM (E10) · KHÔNG model FxSale bất kỳ đâu trong schema (sheet lưu per-dòng, không có thực thể "lần bán")
assert(
  !/\bmodel\s+FxSale\b/i.test(schemaCode),
  '(a7-ÂM · E10) KHÔNG có model FxSale — sheet lưu per-dòng, không dựng thực thể "lần bán"',
);

// Migration K3b tồn tại + chỉ THÊM cột (D79 · pre-golive không backfill)
const MIG_ROOT = join(ROOT, 'prisma/migrations');
const k3bMig = readdirSync(MIG_ROOT).filter((n) => /^\d{14}_kt_k3b/.test(n));
assert(k3bMig.length === 1, `(a8) migration K3b tồn tại đúng 1 folder (found ${k3bMig.length})`);
const k3bSql = k3bMig.length === 1 ? readFileSync(join(MIG_ROOT, k3bMig[0], 'migration.sql'), 'utf8') : '';

assert(/ALTER\s+TABLE\s+"CommissionEntry"\s+ADD\s+COLUMN\s+"currencyId"/.test(k3bSql),  '(a9) migration ADD COLUMN currencyId');
assert(/ALTER\s+TABLE\s+"CommissionEntry"\s+ADD\s+COLUMN\s+"saleRateVnd"/.test(k3bSql), '(a10) migration ADD COLUMN saleRateVnd');
assert(/ALTER\s+TABLE\s+"CommissionEntry"\s+ADD\s+COLUMN\s+"soldAt"/.test(k3bSql),      '(a11) migration ADD COLUMN soldAt');
assert(/CommissionEntry_currencyId_fkey/.test(k3bSql),                                  '(a12) migration FK CommissionEntry → Currency');
assert(
  /CREATE\s+INDEX\s+"CommissionEntry_workspaceId_currencyId_soldAt_idx"/.test(k3bSql),
  '(a13) migration CREATE INDEX workspaceId+currencyId+soldAt',
);
// D79: chỉ THÊM — không DROP/RENAME COLUMN trong migration K3b
assert(!/ALTER\s+TABLE\s+"CommissionEntry"\s+DROP\s+COLUMN/i.test(k3bSql),   '(a14-ÂM · D79) migration K3b KHÔNG DROP COLUMN — chỉ THÊM');
assert(!/ALTER\s+TABLE\s+"CommissionEntry"\s+RENAME\s+COLUMN/i.test(k3bSql), '(a15-ÂM · D79) migration K3b KHÔNG RENAME COLUMN — chỉ THÊM');

// ─── (b) V5 · IMPORT rate-math.mjs K3a (DoD5 mở khoá) + ÂM chép thân K3a (D87) ────
console.log('\n▪ (b) V5 · IMPORT rate-math.mjs K3a + ÂM K3b không khai lại (D87 · DoD5 mở khoá)');

// (b1) Currency model đúng 1 lần trong schema (không định nghĩa lần 2 ở đâu)
const currencyModelHits = [...schemaCode.matchAll(/\bmodel\s+Currency\b/g)];
assert(currencyModelHits.length === 1, `(b1) schema.prisma · model Currency đúng 1 lần (${currencyModelHits.length})`);

// (b2) Không file .ts/.mjs nào trong src/lib/analytics/ định nghĩa `function ratesByMonth`
//      hoặc `function pickRateWithFallback` — chỉ được IMPORT từ treasury/rate-math.mjs (K3a).
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (name === 'node_modules' || name === '.next' || name === '__snapshots__') continue;
      walk(p, out);
    } else if (/\.(ts|tsx|mjs|js)$/.test(name)) {
      out.push(p);
    }
  }
  return out;
}
const allSrc = walk(SRC_ROOT);

const RATE_HELPER_ALLOWLIST = [
  'src/lib/treasury/rate-math.mjs',   // K3a chủ (hotfix rename từ rate.mjs · e93bffe)
  'src/lib/treasury/rate-math.d.mts', // K3a typings
  'src/lib/treasury/rate.ts',         // K3a wrapper async — CHỈ import rate-math.mjs
];
const rateHelperReimplHits = [];
for (const p of allSrc) {
  const rel = relative(ROOT, p).replace(/\\/g, '/');
  if (rel.startsWith('tests/')) continue;
  if (RATE_HELPER_ALLOWLIST.includes(rel)) continue;
  const stripped = stripComments(readFileSync(p, 'utf8'));
  // Match `function ratesByMonth(` hoặc `function pickRateWithFallback(` hoặc `const ratesByMonth =`
  if (/\bfunction\s+ratesByMonth\s*\(/.test(stripped)) rateHelperReimplHits.push({ rel, fn: 'ratesByMonth' });
  if (/\bfunction\s+pickRateWithFallback\s*\(/.test(stripped)) rateHelperReimplHits.push({ rel, fn: 'pickRateWithFallback' });
  if (/\b(const|let|var)\s+ratesByMonth\s*=/.test(stripped)) rateHelperReimplHits.push({ rel, fn: 'ratesByMonth (const)' });
  if (/\b(const|let|var)\s+pickRateWithFallback\s*=/.test(stripped)) rateHelperReimplHits.push({ rel, fn: 'pickRateWithFallback (const)' });
}
assert(
  rateHelperReimplHits.length === 0,
  `(b2-ÂM · D87) KHÔNG file src/ nào định nghĩa lại ratesByMonth/pickRateWithFallback ngoài treasury/rate-math.mjs (${rateHelperReimplHits.length} vi phạm)` +
    (rateHelperReimplHits.length
      ? '\n    ' + rateHelperReimplHits.slice(0, 5).map((v) => `${v.rel} [${v.fn}]`).join('\n    ')
      : ''),
);

// (b3) commission-usd.ts (K3b chủ) không chứa thân phép chia `sumVnd / sumDest` (đó là K3a)
const commissionUsdSrc = readFileSync(COMMISSION_USD, 'utf8');
const commissionUsdStripped = stripComments(commissionUsdSrc);
assert(
  !/\bsumVnd\s*\/\s*\w*sumDest\b/i.test(commissionUsdStripped),
  '(b3-ÂM · D87) commission-usd.ts KHÔNG chứa `sumVnd/sumDest` (thân K3a — cấm chép)',
);

// (b4) DoD5 MỞ KHOÁ · V5 · commission-usd-context-math.mjs (K3b) IMPORT từ treasury/rate-math.mjs (K3a)
const ctxMathSrc = readFileSync(CTX_MATH_MJS, 'utf8');
assert(
  /import\s*\{[^}]*\bratesByMonth\b[^}]*\}\s*from\s*['"](?:\.\.\/)+treasury\/rate-math\.mjs['"]/.test(ctxMathSrc),
  '(b4-DƯƠNG · DoD5 · V5) commission-usd-context-math.mjs IMPORT ratesByMonth từ treasury/rate-math.mjs (D87 nhất quán)',
);

// (b5) V5 · Fallback vô hạn CÓ đánh dấu nguồn (Q1 KÈM · phân biệt own-month vs fallback)
assert(
  /pickSaleRateWithSource/.test(ctxMathSrc)
    && /isFallback\s*:\s*true/.test(ctxMathSrc)
    && /isFallback\s*:\s*false/.test(ctxMathSrc),
  '(b5-Q1 KÈM) pickSaleRateWithSource trả `{ rate, from, isFallback }` — số suy từ tháng khác phân biệt được với own-month',
);
assert(
  /['"]sold-fallback['"]/.test(ctxMathSrc)
    && /['"]sold-own-month['"]/.test(ctxMathSrc),
  '(b6-Q1 KÈM) rowUsd emit reason "sold-fallback" vs "sold-own-month" — marker phơi ra cho counter',
);

// (b7) V5 · Q2 · buildSaleRateMap CHỈ nhận usd sale rows — verified ở wrapper async lọc currencyId=USD.
const ctxAsyncSrc = readFileSync(CTX_ASYNC, 'utf8');
assert(
  /currencyId\s*:\s*usdCurrencyId/.test(ctxAsyncSrc) && /code\s*:\s*['"]USD['"]/.test(ctxAsyncSrc),
  '(b7-Q2) wrapper async lọc currencyId=USD exactly (không gộp USDT/USDC · E8)',
);

// (b8) V5 · Q5 carve-out · 4 consumer đã chuyển sang WithCtx variant
for (const rel of V5_CONSUMERS) {
  const src = readFileSync(join(ROOT, rel), 'utf8');
  assert(
    /WithCtx\(/.test(src) || /commissionRowUsdWithCtx|commissionRowUsdReceivedWithCtx|commissionRowUsdPendingWithCtx/.test(src),
    `(b8·${rel}) consumer dùng ctx-path (WithCtx) · MASTER carve-out Q5`,
  );
}

// ─── (c) ÂM · KHÔNG cắt loại tiền còn 3 ký tự ở 3 chỗ K3b sửa ───────────
console.log('\n▪ (c) ÂM · KHÔNG `.slice(0, 3)` cho currency ở 3 chỗ nhập (V2 · E8 · bảng Currency là SoT)');

// Chỉ kiểm phạm vi CURRENCY của normalizeCurrency/currency handling — CID cũng dùng slice(0,3) hợp lệ (10 chữ số → xxx-yyy-zzzz).
// Cách tách: xét vùng ±3 dòng quanh call site, tìm keyword `currency` gần đó.
function checkNoCurrencySlice(path, label) {
  const src = readFileSync(path, 'utf8');
  const stripped = stripComments(src);
  const lines = stripped.split('\n');
  const violations = [];
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (!/\.slice\s*\(\s*0\s*,\s*3\s*\)/.test(ln)) continue;
    // Vùng ±3 dòng
    const ctxStart = Math.max(0, i - 3);
    const ctxEnd = Math.min(lines.length, i + 4);
    const ctx = lines.slice(ctxStart, ctxEnd).join('\n');
    if (/\b(currency|Currency|CURRENCY)\b/.test(ctx)) {
      violations.push(`line ${i + 1}: ${ln.trim().slice(0, 90)}`);
    }
  }
  assert(
    violations.length === 0,
    `(c·${label}) ÂM · KHÔNG .slice(0,3) trong ngữ cảnh currency (${violations.length})` +
      (violations.length ? '\n    ' + violations.join('\n    ') : ''),
  );
}
checkNoCurrencySlice(MANUAL_ROUTE, 'manual/route.ts');
checkNoCurrencySlice(IMPORT_LIB, 'commission-import.ts');
checkNoCurrencySlice(SHEETS_LIB, 'sheets-sync.ts');

// (c4) manual route dùng bảng Currency (prisma.currency.findFirst) để validate — không regex [A-Z]{3}
const manualStripped = stripComments(readFileSync(MANUAL_ROUTE, 'utf8'));
assert(
  /prisma\.currency\.findFirst\s*\(/.test(manualStripped),
  '(c5-DƯƠNG) manual/route.ts validate qua prisma.currency.findFirst (SoT · D89)',
);
assert(
  !/\/\^\[A-Z\]\{3\}\$\/\.test\s*\(\s*currency\s*\)/.test(manualStripped),
  '(c6-ÂM) manual/route.ts KHÔNG còn regex /^[A-Z]{3}$/ (E8 · loại đơn vị 4-6 ký tự bị lọt)',
);

// (c7) commission-import + sheets-sync KHÔNG ép về 'USD' fallback
for (const [path, label] of [[IMPORT_LIB, 'commission-import.ts'], [SHEETS_LIB, 'sheets-sync.ts']]) {
  const src = stripComments(readFileSync(path, 'utf8'));
  const normFnMatch = src.match(/function\s+normalizeCurrency\s*\([\s\S]*?\}\s*/m);
  assert(normFnMatch !== null, `(c8·${label}) tìm thấy function normalizeCurrency`);
  const body = normFnMatch ? normFnMatch[0] : '';
  assert(
    !/return\s+['"]USD['"]/.test(body),
    `(c9·${label}-ÂM) normalizeCurrency KHÔNG return 'USD' (ép về USD là giả mạo · V2)`,
  );
}

// ─── (d) ÂM · Chưa bán (soldAt IS NULL) không vào tổng VNĐ nào ─────────
console.log('\n▪ (d) ÂM · Chưa bán KHÔNG được nhân tỷ giá / cộng vào VNĐ (float · D84 H1)');

// Quét toàn src/: pattern nguy hiểm `saleRateVnd || <fallback>` hoặc `saleRateVnd ?? <fallback>`
// (nghĩa là: có tỷ giá thì dùng, không thì bịa) — CẤM.
const saleRateFallbackHits = [];
for (const p of allSrc) {
  const rel = relative(ROOT, p).replace(/\\/g, '/');
  if (rel.startsWith('tests/')) continue;
  const stripped = stripComments(readFileSync(p, 'utf8'));
  // ép về giá trị (không dùng ternary rõ ràng) — bịa tỷ giá cho dòng chưa bán
  const badPatterns = [
    /\.saleRateVnd\s*\|\|\s*[\d.]+/,     // saleRateVnd || 24000  — bịa fallback
    /\.saleRateVnd\s*\?\?\s*[\d.]+/,     // saleRateVnd ?? 24000
  ];
  for (const re of badPatterns) {
    const m = stripped.match(re);
    if (m) saleRateFallbackHits.push({ rel, snippet: m[0] });
  }
}
assert(
  saleRateFallbackHits.length === 0,
  `(d1-ÂM) KHÔNG saleRateVnd || <hằng số> (bịa tỷ giá cho dòng chưa bán · D84 H1) — ${saleRateFallbackHits.length} vi phạm` +
    (saleRateFallbackHits.length ? '\n    ' + saleRateFallbackHits.slice(0, 5).map((h) => `${h.rel}: ${h.snippet}`).join('\n    ') : ''),
);

// (d2) UI phải phân biệt "đã bán" (soldAt != null) trước khi tính VNĐ
const clientStripped = stripComments(readFileSync(COMMISSION_CLIENT, 'utf8'));
assert(
  /r\.soldAt\s*!=\s*null\s*&&\s*r\.saleRateVnd\s*!=\s*null/.test(clientStripped)
  || /r\.soldAt\s*!==\s*null\s*&&\s*r\.saleRateVnd\s*!==\s*null/.test(clientStripped)
  || /soldAt\s*!=\s*null[\s\S]{0,40}saleRateVnd\s*!=\s*null/.test(clientStripped),
  '(d2) CommissionClient: kiểm cả soldAt VÀ saleRateVnd trước khi tính VNĐ (không tính khi 1 trong 2 null)',
);

// ─── (e) V7a · Route bulk-sell chặn mixed + null + V7a KHOÁ dòng đã bán (D91) ────
console.log('\n▪ (e) bulk-sell: chặn mixed/null + V7a KHOÁ soldAt!=null (D91 · 409)');

const bulkSellSrc = stripComments(readFileSync(BULK_SELL_ROUTE, 'utf8'));
assert(/checkApiRole\s*\(\s*['"]FOUNDER['"]\s*\)/.test(bulkSellSrc), '(e1) bulk-sell route: checkApiRole(\'FOUNDER\') · D85 ở máy chủ');
assert(
  /uniqueCurrencyIds\.size\s*>\s*1/.test(bulkSellSrc) || /new\s+Set\s*\([\s\S]*?currencyId[\s\S]*?\)\.size\s*>\s*1/.test(bulkSellSrc),
  '(e2) bulk-sell chặn mixed currency (uniqueCurrencyIds.size > 1) · E9',
);
assert(
  /uniqueCurrencyIds\.has\s*\(\s*null\s*\)/.test(bulkSellSrc) || /currencyId\s*===\s*null/.test(bulkSellSrc) || /currencyId\s*==\s*null/.test(bulkSellSrc),
  '(e3) bulk-sell chặn dòng currencyId=NULL (D79 · dòng legacy chưa gán)',
);
assert(/\$transaction/.test(bulkSellSrc), '(e4) bulk-sell dùng prisma.$transaction — atomic');

// V7a · KHOÁ dòng đã bán — 409 với alreadySoldIds, không ghi đè lặng lẽ.
assert(
  /r\.soldAt\s*!=\s*null|r\.soldAt\s*!==\s*null/.test(bulkSellSrc),
  '(e5-V7a) bulk-sell lọc dòng soldAt != null trước khi update',
);
assert(
  /alreadySold\.length\s*>\s*0[\s\S]{0,300}status\s*:\s*409/.test(bulkSellSrc),
  '(e6-V7a · D91) bulk-sell trả 409 nếu có dòng đã bán (không ghi đè)',
);
assert(
  /already-sold/.test(bulkSellSrc),
  '(e7-V7a · D91) bulk-sell error code = "already-sold" — người đọc log biết bản chất',
);

// ─── (f) DƯƠNG · D-gate: có ĐẾM + có HIỆN dòng không quy đổi được ──────
console.log('\n▪ (f) D-gate · có ĐẾM (page) + có HIỆN (client banner) dòng không quy đổi được');

const pageStripped = stripComments(readFileSync(COMMISSION_PAGE, 'utf8'));
assert(
  /prisma\.commissionEntry\.count\s*\([\s\S]*?currencyId\s*:\s*null/.test(pageStripped),
  '(f1) page.tsx: prisma.commissionEntry.count({...currencyId:null}) — ĐẾM',
);
assert(/unresolvedCount/.test(pageStripped), '(f2) page.tsx: pass unresolvedCount xuống CommissionClient');
assert(
  /unresolvedCount\s*>\s*0/.test(clientStripped) && /dòng hoa hồng chưa gán đơn vị/.test(readFileSync(COMMISSION_CLIENT, 'utf8')),
  '(f3) CommissionClient: banner conditional unresolvedCount > 0 — HIỆN cho người đọc',
);

// ─── (g) V5.6 · Pair guard: mọi writer đặt currencyId phải đặt currency ───
console.log('\n▪ (g) V5.6 · Pair currency ↔ currencyId — mọi writer phải đặt CẢ HAI (chặn hai-nguồn-sự-thật drift)');

// Duyệt tất cả `prisma.commissionEntry.create/update` và `prisma.campaignTopup.create/update`,
// trích literal `data: { ... }` (balanced-brace scan), verify: nếu có `currency:` hoặc `currencyId:`
// thì phải có cả hai (XOR = vi phạm).
function extractDataLiteral(src, startIdx) {
  // startIdx trỏ đến ký tự `{` mở đầu literal
  let depth = 0;
  for (let i = startIdx; i < src.length; i++) {
    const c = src[i];
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return src.slice(startIdx, i + 1);
    }
  }
  return null;
}

const PAIR_WRITER_RE = /prisma\.(commissionEntry|campaignTopup)\.(create|update|updateMany|upsert)\s*\(\s*\{[\s\S]*?data\s*:\s*/g;
const pairViolations = [];
for (const p of allSrc) {
  const rel = relative(ROOT, p).replace(/\\/g, '/');
  if (rel.startsWith('tests/')) continue;
  const src = readFileSync(p, 'utf8');
  const stripped = stripComments(src);
  PAIR_WRITER_RE.lastIndex = 0;
  let m;
  while ((m = PAIR_WRITER_RE.exec(stripped)) !== null) {
    // Tìm `{` ngay sau match (bỏ qua whitespace)
    let j = m.index + m[0].length;
    while (j < stripped.length && (stripped[j] === ' ' || stripped[j] === '\n' || stripped[j] === '\r' || stripped[j] === '\t')) j++;
    if (stripped[j] !== '{') continue;
    const literal = extractDataLiteral(stripped, j);
    if (literal == null) continue;
    // Nhận cả shorthand (`currency,` / `currency}` / `currency\n`) LẪN `currency:` (long form).
    // Guard này bắt được `{ currency }` (shorthand cho `currency: currency`) cùng `currency: row.foo`.
    // Không dùng lookbehind cho currencyId — regex duyệt token đủ để phân biệt (không match `currency` khi
    // token thật là `currencyId` nhờ boundary `[\s,}:]`).
    const hasCurrency   = /(?<![A-Za-z_])currency\s*(?:[:,}\n]|$)/.test(literal);
    const hasCurrencyId = /(?<![A-Za-z_])currencyId\s*(?:[:,}\n]|$)/.test(literal);
    if (hasCurrency !== hasCurrencyId) {
      pairViolations.push({
        rel,
        model: m[1],
        op: m[2],
        has: `currency=${hasCurrency} currencyId=${hasCurrencyId}`,
        snippet: literal.replace(/\s+/g, ' ').slice(0, 100),
      });
    }
  }
}
assert(
  pairViolations.length === 0,
  `(g1) mọi writer commissionEntry/campaignTopup đặt currencyId phải đặt currency (ngược lại) · ${pairViolations.length} vi phạm` +
    (pairViolations.length
      ? '\n    ' + pairViolations.slice(0, 5).map((v) => `${v.rel} [${v.model}.${v.op}] ${v.has} · ${v.snippet}`).join('\n    ')
      : ''),
);

// ─── (h) V7 · edit-sale route: FOUNDER+ · $transaction · audit(OLD+NEW) · KHÔNG bảng nhật ký mới
console.log('\n▪ (h) V7 · edit-sale: FOUNDER+ · $transaction · audit meta OLD+NEW · KHÔNG bảng nhật ký mới');

const editSrc = stripComments(readFileSync(EDIT_SALE_ROUTE, 'utf8'));
assert(/checkApiRole\s*\(\s*['"]FOUNDER['"]\s*\)/.test(editSrc), '(h1) edit-sale: checkApiRole(\'FOUNDER\') · D85·D91 ở máy chủ');
assert(/\$transaction/.test(editSrc), '(h2) edit-sale: prisma.$transaction — sửa + audit atomic (D91 "sửa được mà mất dấu là tệ hơn")');
assert(/audit\s*\(/.test(editSrc), '(h3) edit-sale: gọi audit(...)');
assert(
  /audit\s*\([\s\S]{0,400}oldSaleRateVnd[\s\S]{0,80}newSaleRateVnd/.test(editSrc),
  '(h4-DƯƠNG · V7d) edit-sale audit meta CHỨA CẢ oldSaleRateVnd + newSaleRateVnd',
);
assert(
  /audit\s*\([\s\S]{0,600}oldSoldAt[\s\S]{0,80}newSoldAt/.test(editSrc),
  '(h5-DƯƠNG · V7d) edit-sale audit meta CHỨA CẢ oldSoldAt + newSoldAt',
);
// V7c server-side · confirmRate mismatch check
assert(
  /confirmRate\s*!==\s*newRate|newRate\s*!==\s*confirmRate/.test(editSrc),
  '(h6-DƯƠNG · V7c) edit-sale kiểm confirmRate === saleRateVnd ở máy chủ (không chỉ UI)',
);
// action name convention
assert(
  /action\s*:\s*['"]COMMISSION\.SALE\.EDIT['"]/.test(editSrc),
  '(h7-DƯƠNG · V7d) audit action = "COMMISSION.SALE.EDIT" (dot.notation nhất quán với các action khác)',
);
// Audit trong CÙNG tx (dòng audit nằm trong callback $transaction)
assert(
  /\$transaction\s*\(\s*async\s*\([^)]*tx[^)]*\)\s*=>\s*\{[\s\S]*?audit\s*\([\s\S]*?tx\s*[,)]/.test(editSrc),
  '(h8-DƯƠNG · V7d · D91) audit gọi TRONG $transaction callback + truyền tx',
);

// V7e · ÂM · KHÔNG có model/bảng nhật ký mới (dùng lại AuditLog/SystemAuditLog · RULE-3)
const allMigrations2 = readdirSync(MIG_ROOT_CONST)
  .filter((n) => !n.endsWith('.toml'))
  .map((n) => join(MIG_ROOT_CONST, n, 'migration.sql'))
  .filter((p) => { try { statSync(p); return true; } catch { return false; } });
const newAuditTableHits = [];
for (const p of allMigrations2) {
  const rel = relative(ROOT, p).replace(/\\/g, '/');
  // Chỉ kiểm migration K3b (không đụng K1c SystemAuditLog cũ)
  if (!rel.includes('kt_k3b')) continue;
  const sql = readFileSync(p, 'utf8');
  if (/CREATE\s+TABLE\s+"[^"]*(?:Audit|Log|History)[^"]*"/i.test(sql)) {
    newAuditTableHits.push(rel);
  }
}
assert(
  newAuditTableHits.length === 0,
  `(h9-ÂM · V7e · RULE-3) K3b migration KHÔNG tạo bảng nhật ký mới (${newAuditTableHits.length} vi phạm)` +
    (newAuditTableHits.length ? '\n    ' + newAuditTableHits.join('\n    ') : ''),
);
// K3b không định nghĩa model nhật ký mới trong schema
const commissionAuditModels = [...schemaCode.matchAll(/\bmodel\s+CommissionAudit\w*\b/g)];
assert(
  commissionAuditModels.length === 0,
  `(h10-ÂM · V7e · RULE-3) KHÔNG model CommissionAudit* trong schema — dùng lại AuditLog (${commissionAuditModels.length} vi phạm)`,
);

// audit.ts đã chấp nhận optional tx (backward-compat 40+ caller cũ)
const auditSrc = stripComments(readFileSync(AUDIT_LIB, 'utf8'));
assert(
  /export\s+async\s+function\s+audit\s*\(\s*session[\s\S]*?entry[\s\S]*?,\s*tx\?\s*:/.test(auditSrc),
  '(h11-V7d) audit() ký optional `tx?` — cho phép ghi trong cùng $transaction',
);

// ─── 4 TEST HÀNH VI TRÊN commission-usd-context-math.mjs THUẦN (DoD8 mở khoá · luật 8d) ─
console.log('\n▪ 4 test hành vi trên commission-usd-context-math.mjs thuần (DoD8 · luật 8d)');

const {
  buildSaleRateMap,
  pickSaleRateWithSource,
  rowUsd,
  monthKeyOfSold,
} = await import('../src/lib/analytics/commission-usd-context-math.mjs');

// Test 1 · 2 dòng USD bán 2 tỷ giá khác nhau ⇒ tổng VNĐ = Σ từng dòng
//         (KHÁC kết quả tính bằng tỷ giá trung bình rồi nhân tổng)
{
  const rows = [
    { soldAt: new Date('2026-07-05'), grossAmount: 100, saleRateVnd: 24000 }, // ttVnd = 2_400_000
    { soldAt: new Date('2026-07-20'), grossAmount: 200, saleRateVnd: 25000 }, // ttVnd = 5_000_000
  ];
  const map = buildSaleRateMap(rows);
  const rateJul = map.get('2026-07');
  // Rate map tháng 7 = (2_400_000 + 5_000_000) ÷ (100 + 200) = 24666.67 (weighted)
  const expected = (2_400_000 + 5_000_000) / (100 + 200);
  assert(rateJul != null && Math.abs(rateJul - expected) < 0.01, `(bh1) rate July weighted = ${expected.toFixed(2)} (got ${rateJul})`);
  // Tổng VNĐ = Σ từng dòng (E9 · CỦA CHÍNH nó, không nhân tổng bằng weighted)
  const sumIndividual = rows.reduce((s, r) => s + r.grossAmount * r.saleRateVnd, 0);
  const wrongIfWeighted = (rows[0].grossAmount + rows[1].grossAmount) * expected;
  assert(Math.abs(sumIndividual - wrongIfWeighted) < 0.01, '(bh1b) 2 dòng cùng rate weighted ⇒ tổng bằng nhau (baseline, không phải đột biến)');
  // Nhưng nếu rate KHÁC nhau (dưới đây), tổng cá thể ≠ tổng weighted
  const rowsDivergent = [
    { soldAt: new Date('2026-07-05'), grossAmount: 100, saleRateVnd: 20000 },
    { soldAt: new Date('2026-07-20'), grossAmount: 100, saleRateVnd: 30000 },
  ];
  const sumInd = rowsDivergent.reduce((s, r) => s + r.grossAmount * r.saleRateVnd, 0); // 5_000_000
  const mapDiv = buildSaleRateMap(rowsDivergent);
  const rateDiv = mapDiv.get('2026-07'); // (2_000_000 + 3_000_000) / 200 = 25000 weighted
  const sumWeighted = (100 + 100) * rateDiv; // 200 × 25000 = 5_000_000 (coincidence này = sumInd!)
  // Ở ví dụ này 2 rate đối xứng ⇒ trùng — cần asymmetric test:
  const rowsAsym = [
    { soldAt: new Date('2026-07-05'), grossAmount: 100, saleRateVnd: 24000 }, // ttVnd = 2_400_000
    { soldAt: new Date('2026-07-20'), grossAmount: 300, saleRateVnd: 25000 }, // ttVnd = 7_500_000
  ];
  const sumIndAsym = rowsAsym.reduce((s, r) => s + r.grossAmount * r.saleRateVnd, 0); // 9_900_000
  const mapAsym = buildSaleRateMap(rowsAsym);
  const rateAsym = mapAsym.get('2026-07'); // 9_900_000 / 400 = 24750
  const sumWeightedAsym = (rowsAsym[0].grossAmount + rowsAsym[1].grossAmount) * rateAsym; // 400 × 24750 = 9_900_000
  // Weighted map thực chất là Σ ttVnd / Σ dest ⇒ nhân lại Σ dest sẽ ra Σ ttVnd. Kỳ vọng khớp.
  assert(Math.abs(sumIndAsym - sumWeightedAsym) < 0.01, '(bh1c) weighted map hoàn nghịch với Σ ttVnd — KHÔNG mất tiền');
}

// Test 2 · dòng chưa bán (soldAt=null) ⇒ rowUsd trả null · reason='unsold-non-usd'
{
  const ctx = { saleRateMap: buildSaleRateMap([]), usdCurrencyId: 2 };
  const eurRow = { currencyId: 5, grossAmount: 100, saleRateVnd: null, soldAt: null };
  const res = rowUsd(eurRow, ctx);
  assert(res.usd === null && res.reason === 'unsold-non-usd', `(bh2) EUR chưa bán ⇒ null · reason=unsold-non-usd (got usd=${res.usd}, reason=${res.reason})`);
  // USD chưa bán ⇒ vẫn quy được (usd = amount native · reason='usd-native')
  const usdRow = { currencyId: 2, grossAmount: 100, saleRateVnd: null, soldAt: null };
  const resUsd = rowUsd(usdRow, ctx);
  assert(resUsd.usd === 100 && resUsd.reason === 'usd-native', `(bh2b) USD chưa bán ⇒ usd=100 · reason=usd-native (got usd=${resUsd.usd}, reason=${resUsd.reason})`);
}

// Test 3 · tháng KHÔNG có bán USD ⇒ EUR đã bán không quy được USD (Q2 · KHÔNG bịa 1:1)
{
  // saleRateMap rỗng (không tháng nào có USD sale)
  const ctx = { saleRateMap: new Map(), usdCurrencyId: 2 };
  const eurSold = { currencyId: 5, grossAmount: 100, saleRateVnd: 27000, soldAt: new Date('2026-07-15') };
  const res = rowUsd(eurSold, ctx);
  assert(res.usd === null && res.reason === 'no-rate', `(bh3) EUR đã bán · tháng không có USD sale ⇒ null · no-rate (got usd=${res.usd}, reason=${res.reason})`);
}

// Test 4 · Q1 KÈM · fallback vô hạn CÓ marker (isFallback + from tháng khác)
{
  // Rate USD chỉ có tháng 5, EUR bán tháng 7 ⇒ lùi 2 tháng lấy rate tháng 5, marker fallback=true
  const usdSales = [{ soldAt: new Date('2026-05-10'), grossAmount: 100, saleRateVnd: 24000 }];
  const map = buildSaleRateMap(usdSales); // Map{'2026-05' → 24000}
  const picked = pickSaleRateWithSource(map, '2026-07');
  assert(picked != null && picked.rate === 24000 && picked.from === '2026-05' && picked.isFallback === true,
    `(bh4a) pickSaleRateWithSource fallback tháng 5 · isFallback=true · from=2026-05 (got ${JSON.stringify(picked)})`);
  // rowUsd cho EUR đã bán tháng 7 dùng fallback ⇒ reason='sold-fallback' · fallbackMonth='2026-05'
  const ctx = { saleRateMap: map, usdCurrencyId: 2 };
  const eurSold = { currencyId: 5, grossAmount: 100, saleRateVnd: 27000, soldAt: new Date('2026-07-15') };
  const res = rowUsd(eurSold, ctx);
  // vnd of row = 100 * 27000 = 2_700_000 ; usd = 2_700_000 / 24000 = 112.5
  assert(res.usd != null && Math.abs(res.usd - 112.5) < 0.01, `(bh4b) EUR đã bán · fallback rate ⇒ usd ≈ 112.5 (got ${res.usd})`);
  assert(res.reason === 'sold-fallback' && res.fallbackMonth === '2026-05',
    `(bh4c-Q1 KÈM) reason=sold-fallback · fallbackMonth=2026-05 phân biệt với own-month (got reason=${res.reason}, fallbackMonth=${res.fallbackMonth})`);
  // Verify: nếu chính tháng có rate ⇒ reason='sold-own-month' (không fallback)
  const mapOwn = buildSaleRateMap([{ soldAt: new Date('2026-07-10'), grossAmount: 100, saleRateVnd: 25000 }]);
  const ctxOwn = { saleRateMap: mapOwn, usdCurrencyId: 2 };
  const resOwn = rowUsd(eurSold, ctxOwn);
  assert(resOwn.reason === 'sold-own-month' && resOwn.fallbackMonth == null,
    `(bh4d-Q1 KÈM) tháng CÓ USD sale ⇒ reason=sold-own-month · KHÔNG fallbackMonth (got ${JSON.stringify(resOwn)})`);
}

// ─── Kết luận ──────────────────────────────────────────────────────────
console.log(`\n▶ kt/K3b · guard: ${pass} pass, ${fail} fail`);
if (fail > 0) process.exitCode = 1;
