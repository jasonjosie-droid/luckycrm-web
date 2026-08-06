// money-backlog · M3 (2026-08-07) — fees-taxonomy: classifyFee + INV-C.
// Source-level assertions + pure-JS mirror của TAX_RE / classifyFee. Không mở DB.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(a, b, msg) {
  if (JSON.stringify(a) === JSON.stringify(b)) ok(`${msg} → ${JSON.stringify(a)}`);
  else bad(`${msg} · expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

console.log('\n▶ fees-taxonomy (M3)');

const cwd = process.cwd();
const taxonomySrc  = readFileSync(resolve(cwd, 'src/lib/fees-taxonomy.ts'), 'utf8');
const syncSrc      = readFileSync(resolve(cwd, 'src/lib/sync-upsert.ts'), 'utf8');
const schemaSrc    = readFileSync(resolve(cwd, 'prisma/schema.prisma'), 'utf8');
const migrationSrc = readFileSync(resolve(cwd, 'prisma/migrations/20260807000000_money_m3_fees_breakdown_threshold_usd/migration.sql'), 'utf8');

function stripComments(s) {
  return s.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
}
const syncCode = stripComments(syncSrc);

// ─── [1] TAX_RE token set ───────────────────────────────────────
console.log('\n▪ [1] TAX_RE token set');
if (/TAX_RE = \/\\b\(VAT\|GST\|IVA\|DST\|Sales Tax\|Consumption Tax\|Tax\)\\b\/i/.test(taxonomySrc))
  ok('TAX_RE bắt VAT|GST|IVA|DST|Sales Tax|Consumption Tax|Tax với \\b word boundary + case-insensitive');
else bad('TAX_RE regex sai signature — kiểm token set + word boundary');

// ─── [2] Schema · 2 cột mới (M3-b đính chính) + xoá comment sai ──
// M3-b (2026-08-07): thresholdAmount/*Usd bị rút vì trùng paymentThresholdAmount
// (đã có sẵn schema:335). Chỉ giữ feesBreakdownJson + paymentThresholdAmountUsd.
console.log('\n▪ [2] schema.prisma · 2 cột mới + xoá comment sai');
for (const col of ['feesBreakdownJson', 'paymentThresholdAmountUsd']) {
  if (new RegExp(`${col}\\s+`).test(schemaSrc)) ok(`schema có ${col}`);
  else bad(`schema THIẾU ${col}`);
}
// Sau M3-b, thresholdAmount ĐƠN (không tiền tố payment) KHÔNG được xuất hiện.
if (!/\bthresholdAmount\s+Decimal/.test(schemaSrc)) ok('schema KHÔNG còn cột thresholdAmount đơn (M3-b rút)');
else bad('schema VẪN CÓ cột thresholdAmount — M3-b sót');
if (!/\bthresholdAmountUsd\s+Decimal/.test(schemaSrc)) ok('schema KHÔNG còn cột thresholdAmountUsd đơn (M3-b rút)');
else bad('schema VẪN CÓ cột thresholdAmountUsd — M3-b sót');
// Comment sai KHÔNG được còn trong file (kể cả nội dung nguyên bản của công thức
// ngược "paymentsTotal - taxAmount - feeAmount"). DoD grep phải RỖNG.
if (!/paymentsTotal - taxAmount/.test(schemaSrc)) ok('schema.prisma KHÔNG còn công thức ngược "paymentsTotal - taxAmount"');
else bad('schema.prisma VẪN CÓ công thức ngược cũ — chưa xoá');
if (!/paymentsTotal = totalAds/.test(schemaSrc)) ok('schema.prisma KHÔNG còn định nghĩa sai "paymentsTotal = totalAds"');
else bad('schema.prisma VẪN CÓ "paymentsTotal = totalAds"');

// ─── [3] Migration · chỉ ADD COLUMN, 0 DROP, 0 NOT NULL, 0 DEFAULT ─
// M3-b: kỳ vọng đúng 2 ADD COLUMN (feesBreakdownJson · paymentThresholdAmountUsd).
console.log('\n▪ [3] migration.sql · chỉ ADD COLUMN');
{
  const addCount = (migrationSrc.match(/ADD COLUMN/g) || []).length;
  const dropCount = (migrationSrc.match(/\bDROP\b/g) || []).length;
  const notNullCount = (migrationSrc.match(/NOT NULL/g) || []).length;
  const defaultCount = (migrationSrc.match(/\bDEFAULT\b/g) || []).length;
  (addCount === 2) ? ok(`ADD COLUMN đúng 2 lần (=${addCount})`) : bad(`ADD COLUMN ${addCount} lần (kỳ vọng 2)`);
  (dropCount === 0) ? ok('0 DROP') : bad(`${dropCount} DROP — phải RỖNG`);
  (notNullCount === 0) ? ok('0 NOT NULL') : bad(`${notNullCount} NOT NULL — phải RỖNG`);
  (defaultCount === 0) ? ok('0 DEFAULT') : bad(`${defaultCount} DEFAULT — phải RỖNG`);
  // Xác nhận cột đúng nội dung
  if (/feesBreakdownJson/.test(migrationSrc)) ok('migration chứa feesBreakdownJson');
  else bad('migration THIẾU feesBreakdownJson');
  if (/paymentThresholdAmountUsd/.test(migrationSrc)) ok('migration chứa paymentThresholdAmountUsd');
  else bad('migration THIẾU paymentThresholdAmountUsd');
}

// ─── [4] sync-upsert · import + wiring ───────────────────────────
console.log('\n▪ [4] sync-upsert.ts · import + nối đường ghi');
if (/from ['"]\.\/fees-taxonomy['"]/.test(syncSrc)) ok('sync-upsert.ts import fees-taxonomy');
else bad('sync-upsert.ts KHÔNG import fees-taxonomy');
for (const marker of ['classifyFee(', 'isKnownLabel(', 'm3TaxNative', 'm3FeeNative', 'feesBreakdownJson', 'paymentThresholdAmountUsd', 'INV-C']) {
  if (syncSrc.includes(marker)) ok(`sync-upsert có marker: ${marker}`);
  else bad(`sync-upsert THIẾU marker: ${marker}`);
}

// INV-C phải NẰM SAU upsert (giống INV-B) để write không phụ thuộc SyncLog fail.
{
  const upsertIdx = syncCode.indexOf('prisma.googleAdsAccount.upsert(');
  const invcIdx = syncCode.indexOf("'fees-taxonomy-inv-c'");
  (upsertIdx > 0 && invcIdx > upsertIdx)
    ? ok('INV-C SyncLog nằm SAU upsert account')
    : bad('INV-C sai vị trí — phải sau upsert');
}

// SyncLog nhãn lạ dùng source='fees-taxonomy'
if (/source: 'fees-taxonomy'/.test(syncSrc)) ok(`SyncLog nhãn lạ dùng source='fees-taxonomy'`);
else bad('SyncLog nhãn lạ THIẾU source đúng');

// ─────────────────────────────────────────────────────────────────
// Pure-JS mirror của classifyFee — bám sát source TAX_RE.
// ─────────────────────────────────────────────────────────────────
const TAX_RE_MIRROR = /\b(VAT|GST|IVA|DST|Sales Tax|Consumption Tax|Tax)\b/i;
function classifyMirror(label) {
  if (label == null || typeof label !== 'string' || label.trim() === '') return 'FEE';
  return TAX_RE_MIRROR.test(label) ? 'TAX' : 'FEE';
}

// ─── [5] 3 nhãn thật D8 (dump KRW 2026-07-29) ────────────────────
console.log('\n▪ [5] 3 nhãn thật D8 phân loại đúng');
eq(classifyMirror('VAT'), 'TAX', 'VAT → TAX');
eq(classifyMirror('France Regulatory Operating Cost'), 'FEE', 'France Regulatory Operating Cost → FEE');
eq(classifyMirror('UK DST Fee'), 'TAX', 'UK DST Fee → TAX (Digital Services Tax dù có hậu tố Fee)');

// ─── [6] Nhãn thuế quốc tế thêm ──────────────────────────────────
console.log('\n▪ [6] Nhãn thuế quốc tế bổ sung');
eq(classifyMirror('GST'), 'TAX', 'GST → TAX (Goods & Services Tax — AU/IN/NZ)');
eq(classifyMirror('IVA'), 'TAX', 'IVA → TAX (Value Added Tax — LATAM/ES)');
eq(classifyMirror('Consumption Tax'), 'TAX', 'Consumption Tax → TAX (JP)');
eq(classifyMirror('Sales Tax'), 'TAX', 'Sales Tax → TAX (US)');

// ─── [7] Nhãn FEE thật ───────────────────────────────────────────
console.log('\n▪ [7] Nhãn FEE thật');
eq(classifyMirror('Platform Fee'), 'FEE', 'Platform Fee → FEE (không phải thuế)');
eq(classifyMirror('Processing Fee'), 'FEE', 'Processing Fee → FEE');

// ─── [8] Nhãn null / rỗng / non-string không throw ───────────────
console.log('\n▪ [8] Guard null/rỗng — không throw');
eq(classifyMirror(null), 'FEE', 'null → FEE (không throw)');
eq(classifyMirror(undefined), 'FEE', 'undefined → FEE');
eq(classifyMirror(''), 'FEE', 'chuỗi rỗng → FEE');
eq(classifyMirror('   '), 'FEE', 'whitespace-only → FEE');
eq(classifyMirror(42), 'FEE', 'non-string (số) → FEE (không throw)');

// ─── [9] INV-C · payload thật CID KRW dump 2026-07-29 ────────────
console.log('\n▪ [9] INV-C · tax + fee === feesTotal (payload KRW thật)');
{
  // Dump thật KRW 2026-07-29 CID 7007082921 (đã đối chiếu §2 CANON):
  //   VAT = 19303 · France Regulatory = 254 · UK DST Fee = 117 · feesTotal = 19674
  const feesBreakdown = [
    { label: 'VAT', amount: 19303 },
    { label: 'France Regulatory Operating Cost', amount: 254 },
    { label: 'UK DST Fee', amount: 117 },
  ];
  let taxSum = 0, feeSum = 0;
  for (const f of feesBreakdown) {
    if (classifyMirror(f.label) === 'TAX') taxSum += f.amount;
    else feeSum += f.amount;
  }
  const feesTotal = 19674;
  const delta = Math.abs(taxSum + feeSum - feesTotal);
  eq(taxSum, 19303 + 117, 'taxSum = VAT + UK DST Fee (DST là thuế)');
  eq(feeSum, 254, 'feeSum = France Regulatory (fee thật)');
  (delta <= 0.01) ? ok(`INV-C: |${taxSum + feeSum} − ${feesTotal}| = ${delta} ≤ 0.01`) : bad(`INV-C lệch: ${delta}`);
}

// ─── [10] feesBreakdown thiếu/null → tax/fee = null (ext bản cũ) ─
console.log('\n▪ [10] feesBreakdown null/undefined → tax/fee = null (backward-compat)');
{
  // Mirror sync-upsert.ts logic: nếu rawFeesBreakdown null hoặc rỗng → tax/fee null.
  function computeSplit(rawFB) {
    const arr = Array.isArray(rawFB) ? rawFB : null;
    if (!arr || arr.length === 0) return { tax: null, fee: null };
    let tax = 0, fee = 0;
    for (const f of arr) {
      if (!f || typeof f !== 'object') continue;
      const label = typeof f.label === 'string' ? f.label : '';
      const amount = typeof f.amount === 'number' ? f.amount : null;
      if (amount == null) continue;
      if (classifyMirror(label) === 'TAX') tax += amount;
      else fee += amount;
    }
    return { tax, fee };
  }
  eq(computeSplit(null), { tax: null, fee: null }, 'null → {tax:null,fee:null}');
  eq(computeSplit(undefined), { tax: null, fee: null }, 'undefined → {tax:null,fee:null}');
  eq(computeSplit([]), { tax: null, fee: null }, 'mảng rỗng → {tax:null,fee:null}');
  eq(computeSplit('not-an-array'), { tax: null, fee: null }, 'chuỗi → {tax:null,fee:null}');
  // Case entry lỗi: amount không phải number → bỏ qua, không throw
  eq(computeSplit([{ label: 'VAT', amount: 'oops' }]), { tax: 0, fee: 0 }, 'amount không phải number → bỏ qua entry, không throw');
}

// ─── [11] Biên regex: token TAX_RE phải đứng riêng \b ────────────
console.log('\n▪ [11] Biên regex TAX_RE · word boundary');
eq(classifyMirror('AdditiveVat'), 'FEE', 'AdditiveVat (không có boundary trước Vat) → FEE — không match TAX_RE');
// 'Tax' đứng cuối chuỗi: đúng là TAX vì word boundary.
eq(classifyMirror('Digital Services Tax'), 'TAX', 'Digital Services Tax → TAX');
// 'Withholding Tax': match 'Tax'
eq(classifyMirror('Withholding Tax'), 'TAX', 'Withholding Tax → TAX');

console.log(`\n→ fees-taxonomy.test: ${pass} pass, ${fail} fail`);
