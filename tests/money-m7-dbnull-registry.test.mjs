// money-backlog · M7 (2026-08-07) — feesBreakdownJson DbNull + Field Registry.
// Source-level assertions (không mở DB, không mock Prisma). 2 mục:
//   VIỆC 1 mirror · sync-upsert.ts chọn DbNull cho mảng null/rỗng, ghi mảng thật khi có.
//   VIỆC 2 source · field-registry.ts có dòng 'otherCost' và 'prevStatus'.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(a, b, msg) {
  if (JSON.stringify(a) === JSON.stringify(b)) ok(`${msg} → ${JSON.stringify(a)}`);
  else bad(`${msg} · expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

console.log('\n▶ money-m7 · feesBreakdownJson DbNull + registry rows');

const cwd = process.cwd();
const syncSrc     = readFileSync(resolve(cwd, 'src/lib/sync-upsert.ts'), 'utf8');
const registrySrc = readFileSync(resolve(cwd, 'src/lib/field-registry.ts'), 'utf8');

function stripComments(s) {
  return s.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
}
const syncCode = stripComments(syncSrc);

// ═════════════════════════════════════════════════════════════════
// [1] sync-upsert.ts · import Prisma từ @prisma/client (cần cho Prisma.DbNull)
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [1] sync-upsert.ts · import Prisma');
if (/import \{[^}]*\bPrisma\b[^}]*\} from ['"]@prisma\/client['"]/.test(syncSrc))
  ok(`sync-upsert import Prisma từ @prisma/client`);
else bad(`sync-upsert THIẾU import Prisma từ @prisma/client`);

// ═════════════════════════════════════════════════════════════════
// [2] sync-upsert.ts · Prisma.DbNull dùng khi mảng rỗng/null
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [2] sync-upsert.ts · Prisma.DbNull thay JS null');
// Marker chính xác: `: Prisma.DbNull;` là fallback branch.
if (/:\s*Prisma\.DbNull\s*;/.test(syncCode))
  ok('có branch fallback `: Prisma.DbNull;` (SQL NULL, không phải JSON null)');
else bad('KHÔNG có branch `: Prisma.DbNull;` — vẫn dùng JS null');

// Không được còn nhánh cũ ": null" cho m3FeesBreakdownJson.
// Nhánh cũ: `: null;` (không phải comment) trong khối gán m3FeesBreakdownJson.
{
  // Tìm khối gán m3FeesBreakdownJson (ternary rawFeesBreakdown → object : X).
  const m = syncCode.match(/const m3FeesBreakdownJson[^;]+;/s);
  if (!m) bad('không tìm thấy khối gán m3FeesBreakdownJson');
  else {
    if (/:\s*Prisma\.DbNull/.test(m[0])) ok('khối m3FeesBreakdownJson dùng Prisma.DbNull');
    else bad('khối m3FeesBreakdownJson KHÔNG dùng Prisma.DbNull');
    // Chặn nhánh cũ literal `: null` trong ternary
    if (!/:\s*null\s*;/.test(m[0])) ok('khối m3FeesBreakdownJson KHÔNG còn `: null;`');
    else bad('khối m3FeesBreakdownJson VẪN CÓ `: null;` — chưa vá');
  }
}

// ═════════════════════════════════════════════════════════════════
// [3] Mirror hành vi: mảng rỗng/null → DbNull; mảng có phần tử → ghi mảng
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [3] mirror hành vi — chọn DbNull vs mảng thật');

// Sentinel giả cho Prisma.DbNull trong test env (KHÔNG import Prisma runtime).
const DbNullSentinel = Symbol('Prisma.DbNull');

// Mirror EXACT logic sync-upsert.ts sau khi vá:
//   const raw = Array.isArray(ba?.feesBreakdown) ? ba.feesBreakdown : null;
//   const value = raw && raw.length > 0 ? raw : DbNull
function m7Choose(ba) {
  const rawFeesBreakdown = Array.isArray(ba?.feesBreakdown) ? ba.feesBreakdown : null;
  return rawFeesBreakdown && rawFeesBreakdown.length > 0
    ? rawFeesBreakdown
    : DbNullSentinel;
}

function isDb(v, msg) {
  if (v === DbNullSentinel) ok(`${msg} → DbNull`);
  else bad(`${msg} · expected DbNull, got ${typeof v === 'symbol' ? v.toString() : JSON.stringify(v)}`);
}

// Case 1 — ba null (ext bản cũ, không gửi billingAccounting)
isDb(m7Choose(null), 'ba=null');

// Case 2 — ba có nhưng thiếu feesBreakdown (parser cũ)
isDb(m7Choose({ spendTotal: 100 }), 'ba.feesBreakdown=undefined');

// Case 3 — feesBreakdown là null explicit
isDb(m7Choose({ feesBreakdown: null }), 'feesBreakdown=null');

// Case 4 — feesBreakdown là mảng RỖNG
isDb(m7Choose({ feesBreakdown: [] }), 'feesBreakdown=[] (mảng rỗng)');

// Case 5 — feesBreakdown là mảng có 1 phần tử
{
  const arr = [{ label: 'VAT', amount: 19303 }];
  const out = m7Choose({ feesBreakdown: arr });
  if (out === arr) ok('feesBreakdown=[{VAT,19303}] → ghi mảng nguyên bản');
  else bad(`feesBreakdown mảng thật KHÔNG được ghi — got ${JSON.stringify(out)}`);
}

// Case 6 — feesBreakdown là mảng nhiều phần tử
{
  const arr = [
    { label: 'VAT', amount: 19303 },
    { label: 'France Regulatory Operating Cost', amount: 254 },
    { label: 'UK DST Fee', amount: 117 },
  ];
  const out = m7Choose({ feesBreakdown: arr });
  if (out === arr) ok('feesBreakdown mảng 3 phần tử → ghi mảng');
  else bad('feesBreakdown mảng 3 phần tử KHÔNG được ghi');
}

// Case 7 — feesBreakdown là non-array (chuỗi)
isDb(m7Choose({ feesBreakdown: 'not-array' }), 'feesBreakdown=chuỗi');

// ═════════════════════════════════════════════════════════════════
// [4] field-registry.ts · có dòng cho 'otherCost'
// ═════════════════════════════════════════════════════════════════
console.log("\n▪ [4] field-registry.ts · có row cho 'otherCost'");
if (/\{\s*key:\s*'otherCost'/.test(registrySrc))
  ok(`registry có row key:'otherCost'`);
else bad(`registry THIẾU row key:'otherCost'`);

// Row phải category 'billing' theo instruction Jason.
{
  const m = registrySrc.match(/\{\s*key:\s*'otherCost'[^}]*\}/);
  if (!m) bad('không tìm thấy row otherCost để kiểm category');
  else {
    if (/category:\s*'billing'/.test(m[0])) ok(`row otherCost category='billing'`);
    else bad(`row otherCost category KHÔNG phải 'billing' — ${m[0].slice(0, 120)}`);
    if (/typedColumn:\s*'otherCost'/.test(m[0])) ok(`row otherCost typedColumn='otherCost' (đã có ở schema)`);
    else bad('row otherCost THIẾU typedColumn');
    if (/render:\s*'money'/.test(m[0])) ok(`row otherCost render='money'`);
    else bad(`row otherCost render sai — ${m[0].slice(0, 120)}`);
  }
}

// ═════════════════════════════════════════════════════════════════
// [5] field-registry.ts · có dòng cho 'prevStatus'
// ═════════════════════════════════════════════════════════════════
console.log("\n▪ [5] field-registry.ts · có row cho 'prevStatus'");
if (/\{\s*key:\s*'prevStatus'/.test(registrySrc))
  ok(`registry có row key:'prevStatus'`);
else bad(`registry THIẾU row key:'prevStatus'`);

{
  const m = registrySrc.match(/\{\s*key:\s*'prevStatus'[^}]*\}/);
  if (!m) bad('không tìm thấy row prevStatus để kiểm meta');
  else {
    if (/render:\s*'text'/.test(m[0])) ok(`row prevStatus render='text'`);
    else bad(`row prevStatus render sai — ${m[0].slice(0, 120)}`);
    if (/category:\s*'identity'/.test(m[0])) ok(`row prevStatus category='identity' (giống 'status')`);
    else bad(`row prevStatus category sai — ${m[0].slice(0, 120)}`);
  }
}

// ═════════════════════════════════════════════════════════════════
// [6] partitionExtRawKeys — banner "Unknown fields" mất otherCost + prevStatus
// ═════════════════════════════════════════════════════════════════
console.log('\n▪ [6] partitionExtRawKeys mirror — 2 field không còn unknown');

// Load các key registry (regex extract để không cần import TS).
const keyMatches = [...registrySrc.matchAll(/key:\s*'([^']+)'/g)];
const KNOWN_KEYS = new Set(keyMatches.map((m) => m[1]));

function partitionMirror(extRaw) {
  const known = [], unknown = [];
  for (const k of Object.keys(extRaw)) {
    if (KNOWN_KEYS.has(k)) known.push(k);
    else unknown.push(k);
  }
  return { known, unknown };
}

// Payload thật (subset) trên /accounts/[cid] hôm nay — CHỈ dùng key ext-side
// hợp lệ (registry map ext key → typedColumn, ví dụ balance → balanceAmount).
const extRawSample = {
  name: 'Account X',
  status: 'ACTIVE',
  prevStatus: 'PENDING',   // M7 · trước = unknown
  otherCost: 39600000,      // M7 · trước = unknown
  balance: 111544,          // ext key (registry map → balanceAmount)
  currency: 'VND',
};
const p = partitionMirror(extRawSample);
if (!p.unknown.includes('otherCost')) ok(`'otherCost' KHÔNG còn ở unknown`);
else bad(`'otherCost' vẫn ở unknown — ${JSON.stringify(p.unknown)}`);
if (!p.unknown.includes('prevStatus')) ok(`'prevStatus' KHÔNG còn ở unknown`);
else bad(`'prevStatus' vẫn ở unknown — ${JSON.stringify(p.unknown)}`);
eq(p.unknown, [], 'unknown = [] sau khi thêm 2 row (mọi field ở sample đều đã biết)');

// Payload chỉ 2 field M7 — chắc chắn cả 2 phải biết.
const onlyM7 = { otherCost: 1, prevStatus: 'PENDING' };
const p2 = partitionMirror(onlyM7);
eq(p2.unknown, [], 'payload chỉ 2 field M7 → unknown = []');
eq(p2.known.sort(), ['otherCost', 'prevStatus'], 'known chứa đúng 2 key M7');

console.log(`\n→ money-m7.test: ${pass} pass, ${fail} fail`);
