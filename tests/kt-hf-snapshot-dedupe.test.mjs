// HF-SNAPSHOT-DEDUPE · GUARD KHỐI (V6 · 5 nhóm a-e) · D140 · D141 (18/08 · L77).
//
// Đọc SOURCE THẬT (readFileSync) + hàm thuần import (luật 8d · E13). Guard
// TUYỆT ĐỐI (luật 8c · không so với HEAD~). Assertion "TRƯỚC"/thứ tự neo
// BẰNG VỊ TRÍ + \b (T4 · bài học §K7c-α-FIX-2).
//
// 5 NHÓM:
//   (a) 🟥 hành vi · sameBusinessValues + computeNetCostNative (hàm thuần
//        `.mjs` + `.d.mts`, luật 8e · KHÔNG có `dedupe.ts` cùng thư mục):
//        · giống hệt ⇒ skip (return true)
//        · đổi paymentsTotal ⇒ tạo (return false)
//        · chỉ đổi convRateUsd/*Usd ⇒ skip (những cột đó KHÔNG ở BUSINESS_FIELDS)
//        · chưa có dòng nào ⇒ tạo (writer branch: `!latest ⇒ create`)
//        · computeNetCostNative(all null) = null; các trường non-null cộng đúng
//   (b) 🟥 ĐỘ PHỦ TRƯỜNG (E13 · E21) — đọc danh sách trường TỪ CHÍNH lời gọi
//        `prisma.billingSnapshot.create` trong sync-upsert.ts và chứng minh
//        MỌI trường nghiệp vụ (native) đều nằm ở BUSINESS_FIELDS + trường
//        `*Usd` / rate / capturedAt đều nằm ở EXCLUDED_FIELDS. Đếm tổng vs
//        tổng, cấm `.test()`. Trường mới thêm mà quên so ⇒ ĐỎ.
//   (c) 🟥 ÂM (E20 mặt dương) — sync-upsert.ts KHÔNG có nhánh update/upsert
//        BillingSnapshot (chỉ `create`) ⇒ `capturedAt` của dòng cũ bất động.
//        Schema BillingSnapshot KHÔNG có cột `lastSeenAt` (YAGNI · đã có ở
//        GoogleAdsAccount:386-387).
//   (d) 🟥 hành vi · chooseSnapshotsToKeep — dựng chuỗi snapshot NHIỀU THÁNG
//        theo hình dạng THẬT của nguồn (E20 · Decimal ↔ Date), kiểm:
//        · giữ dòng đầu + mới nhất + mọi dòng ĐỔI-GIÁ-TRỊ + CUỐI mỗi tháng
//        · ÂM: dòng cuối tháng KHÔNG bị xoá dù trùng giá trị với trước
//   (e) 🟥 DƯƠNG · migration CHỈ THÊM cột (đọc SQL). ÂM: 0 DROP / 0 ALTER … TYPE.
//
// ≥4 cặp đột biến 2 chiều (E13), MỖI NHÓM ĐỎ ≥1 lần:
//   (a-mut)  sameBusinessValues trả `true` cứng ⇒ nhóm (a) ĐỎ
//   (b-mut)  bỏ 'netCost' khỏi BUSINESS_FIELDS ⇒ nhóm (b) ĐỎ
//   (c-mut1) thêm `capturedAt: new Date()` vào create call ⇒ nhóm (c) ĐỎ
//   (c-mut2) thêm cột `lastSeenAt` vào schema BillingSnapshot ⇒ nhóm (c) ĐỎ
//   (d-mut)  chooseSnapshotsToKeep bỏ nhánh last-of-month ⇒ nhóm (d) ĐỎ
//   (e-mut)  thêm DROP COLUMN vào migration.sql ⇒ nhóm (e) ĐỎ

import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BUSINESS_FIELDS,
  EXCLUDED_FIELDS,
  computeNetCostNative,
  sameBusinessValues,
  pickIncomingBusinessValues,
  chooseSnapshotsToKeep,
  isMoneyBearing,
} from '../src/lib/billing-snapshot/dedupe.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const SRC = resolve(ROOT, 'src');
const SYNC_UPSERT = resolve(SRC, 'lib/sync-upsert.ts');
const DEDUPE_MJS = resolve(SRC, 'lib/billing-snapshot/dedupe.mjs');
const DEDUPE_DMTS = resolve(SRC, 'lib/billing-snapshot/dedupe.d.mts');
const SCHEMA = resolve(ROOT, 'prisma/schema.prisma');
const MIGRATION = resolve(
  ROOT,
  'prisma/migrations/20260819000000_hf_snapshot_dedupe_native/migration.sql',
);
const CID_PAGE = resolve(SRC, 'app/(dash)/accounts/[cid]/page.tsx');
const SNAPSHOT_TABLE = resolve(SRC, 'app/(dash)/accounts/[cid]/BillingSnapshotTable.tsx');
const SCRIPT_DEDUPE = resolve(ROOT, 'scripts/dedupe-billing-snapshots.mjs');

let pass = 0, fail = 0;
const okLog = (m) => { console.log(`  ✓ ${m}`); pass++; };
const badLog = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const assert = (cond, msg) => cond ? okLog(msg) : badLog(msg);
const read = (p) => readFileSync(p, 'utf8');

// stripComments khuôn dùng chung với kt-k5b · kt-k4b · kt-hf-fund-kpi-vnd —
// GIỮ VỊ TRÍ ký tự bằng cách replace nội dung comment bằng spaces cùng chiều
// dài (để regex neo cột 0 / neo vị trí vẫn khớp).
function stripComments(src) {
  let out = src.replace(/\/\*[\s\S]*?\*\//g, (m) => ' '.repeat(m.length));
  out = out.replace(/\{\/\*[\s\S]*?\*\/\}/g, (m) => ' '.repeat(m.length));
  out = out.replace(/(^|[^:])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
  return out;
}

// ─────────────────────────────────────────────────────────────────────────────
// (a) HÀNH VI · dedupe.mjs
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n(a) HÀNH VI · sameBusinessValues + computeNetCostNative');

// Sanity: hàm thuần `.mjs` + `.d.mts`, luật 8e cấm trùng tên gốc `.ts` cùng dir.
{
  const mjs = read(DEDUPE_MJS);
  const dmts = read(DEDUPE_DMTS);
  assert(mjs.length > 500, 'dedupe.mjs tồn tại (>500 ký tự)');
  assert(dmts.length > 200, 'dedupe.d.mts tồn tại (>200 ký tự)');
  // Luật 8e: KHÔNG có `dedupe.ts` cùng dir. Đo bằng thử readFileSync.
  let hasTsSibling = false;
  try {
    readFileSync(resolve(SRC, 'lib/billing-snapshot/dedupe.ts'));
    hasTsSibling = true;
  } catch {}
  assert(!hasTsSibling, 'luật 8e · KHÔNG có src/lib/billing-snapshot/dedupe.ts cùng dir (chỉ .mjs + .d.mts)');
}

// Hành vi: giống hệt ⇒ skip
{
  const prev = {
    balanceAmount: 100.5, currentThresholdAmount: 50, hiddenLimitAmount: null,
    totalSpendAmount: 200, netCost: 210.5, paymentsTotal: 150,
    paymentMethodType: 'CARD', paymentMethodLast4: '1234',
    paymentStatus: 'ACTIVE', billingDate: '2026-08-01',
  };
  const next = { ...prev }; // giống hệt
  assert(sameBusinessValues(prev, next) === true, 'giống hệt ⇒ sameBusinessValues=true (SKIP tạo dòng)');
}

// Hành vi: đổi paymentsTotal ⇒ tạo
{
  const prev = { balanceAmount: 100, paymentsTotal: 50, netCost: 200 };
  const next = { balanceAmount: 100, paymentsTotal: 60, netCost: 200 };
  assert(sameBusinessValues(prev, next) === false, 'đổi paymentsTotal 50→60 ⇒ sameBusinessValues=false (TẠO dòng)');
}

// Hành vi: chỉ đổi convRateUsd/*Usd ⇒ skip (không nằm ở BUSINESS_FIELDS)
{
  const prev = { balanceAmount: 100, paymentsTotal: 50, netCost: 200, convRateUsd: 0.00004, balanceAmountUsd: 0.004 };
  const next = { balanceAmount: 100, paymentsTotal: 50, netCost: 200, convRateUsd: 0.00005, balanceAmountUsd: 0.005 };
  assert(sameBusinessValues(prev, next) === true, 'chỉ đổi convRateUsd/*Usd ⇒ sameBusinessValues=true (Wise-frozen KHÔNG là "giá trị TK")');
}

// Hành vi: chưa có dòng nào ⇒ writer nhánh `!latest ⇒ create` (đọc source).
{
  const src = stripComments(read(SYNC_UPSERT));
  // Cửa ghi: `if (!latest || !sameBusinessValues(latest, incoming))`
  assert(
    /!latest\s*\|\|\s*!sameBusinessValues\s*\(\s*latest\s*,\s*incoming\s*\)/.test(src),
    'writer có nhánh "!latest ⇒ create" (chưa có snapshot ⇒ luôn tạo)',
  );
}

// Hành vi: computeNetCostNative
{
  assert(computeNetCostNative({ spendTotal: null, adjustmentTotal: null, feesTotal: null }) === null,
    'computeNetCostNative(all null) = null');
  assert(computeNetCostNative({ spendTotal: 100, otherCost: 10, adjustmentTotal: 5, feesTotal: 2 }) === 117,
    'computeNetCostNative(100+10+5+2) = 117');
  assert(computeNetCostNative({ spendTotal: 0, otherCost: 39600000, adjustmentTotal: null, feesTotal: null }) === 39600000,
    'computeNetCostNative — ca gốc CID 462 (spend=0 nhưng otherCost=39.6tr)');
}

// Hành vi: pickIncomingBusinessValues shape
{
  const inc = pickIncomingBusinessValues(
    { balanceAmount: 1, totalSpendAmount: 2, paymentMethodType: 'CARD' },
    123,
  );
  assert(inc.balanceAmount === 1 && inc.netCost === 123 && inc.paymentMethodType === 'CARD',
    'pickIncomingBusinessValues chép đúng field + gắn netCostNative');
  assert(Object.keys(inc).length === BUSINESS_FIELDS.length,
    `pickIncomingBusinessValues trả đúng ${BUSINESS_FIELDS.length} field (= BUSINESS_FIELDS.length)`);
}

// ─────────────────────────────────────────────────────────────────────────────
// (b) ĐỘ PHỦ TRƯỜNG — writer create call ↔ BUSINESS_FIELDS
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n(b) ĐỘ PHỦ TRƯỜNG · create call ↔ BUSINESS_FIELDS + EXCLUDED_FIELDS');

const syncSrc = stripComments(read(SYNC_UPSERT));

// Trích body của call `prisma.billingSnapshot.create({ data: { ... } })`.
// Không dùng .test(). Đếm tổng vs tổng.
function extractCreateDataFields(src) {
  const marker = 'await prisma.billingSnapshot.create({';
  const start = src.indexOf(marker);
  if (start < 0) return null;
  const dataIdx = src.indexOf('data:', start);
  if (dataIdx < 0) return null;
  const braceOpen = src.indexOf('{', dataIdx);
  if (braceOpen < 0) return null;
  // Match balanced braces
  let depth = 0;
  let i = braceOpen;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) break; }
  }
  if (i >= src.length) return null;
  const body = src.slice(braceOpen + 1, i);
  // Field names ở cấp 0 (không nested): mỗi field theo dạng `\s*<name>:` ở đầu dòng.
  const fields = [];
  const lines = body.split('\n');
  let bd = 0;
  for (const ln of lines) {
    // Chỉ chấp nhận field ở depth 0 (không đếm field lồng nếu có)
    if (bd === 0) {
      const m = ln.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*:/);
      if (m) fields.push(m[1]);
    }
    for (const c of ln) {
      if (c === '{') bd++;
      else if (c === '}') bd--;
    }
  }
  return fields;
}

const createFields = extractCreateDataFields(syncSrc);
assert(createFields != null && createFields.length > 0, 'trích được danh sách field của prisma.billingSnapshot.create');

if (createFields) {
  // 'accountId' là relation (không phải cột nghiệp vụ, không phải Usd frozen) —
  // KHÔNG thuộc BUSINESS_FIELDS cũng KHÔNG thuộc EXCLUDED_FIELDS "so dedupe";
  // xử riêng.
  const relationFields = new Set(['accountId']);
  const partitioned = { business: [], excluded: [], other: [] };
  for (const f of createFields) {
    if (relationFields.has(f)) continue;
    if (BUSINESS_FIELDS.includes(f)) partitioned.business.push(f);
    else if (EXCLUDED_FIELDS.includes(f)) partitioned.excluded.push(f);
    else partitioned.other.push(f);
  }
  // ĐỘ PHỦ 1: MỌI field nghiệp vụ (native) phải nằm ở BUSINESS_FIELDS.
  assert(partitioned.other.length === 0,
    `ĐỘ PHỦ · 0 field "lạ" ngoài BUSINESS_FIELDS ∪ EXCLUDED_FIELDS ∪ {accountId}. Lạ: [${partitioned.other.join(', ')}]`);

  // ĐỘ PHỦ 2: tổng field trong create = tổng field phân loại được.
  const totalNonRelation = createFields.filter((f) => !relationFields.has(f)).length;
  const totalKnown = partitioned.business.length + partitioned.excluded.length;
  assert(totalKnown === totalNonRelation,
    `ĐỘ PHỦ · tổng vs tổng: known=${totalKnown} = non-relation=${totalNonRelation}`);

  // ĐỘ PHỦ 3: create call phải phủ MỌI BUSINESS_FIELDS (thiếu là nuốt biến động).
  const missing = BUSINESS_FIELDS.filter((f) => !partitioned.business.includes(f));
  assert(missing.length === 0,
    `ĐỘ PHỦ · create call phủ MỌI BUSINESS_FIELDS. Thiếu: [${missing.join(', ')}]`);
}

// ─────────────────────────────────────────────────────────────────────────────
// (c) ÂM · 0 update/upsert BillingSnapshot · 0 cột lastSeenAt mới
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n(c) ÂM · capturedAt bất động · 0 cột lastSeenAt mới');

// sync-upsert.ts chỉ dùng prisma.billingSnapshot.create — CẤM update/upsert.
{
  const src = stripComments(read(SYNC_UPSERT));
  const createCount = (src.match(/prisma\.billingSnapshot\.create\b/g) || []).length;
  const updateCount = (src.match(/prisma\.billingSnapshot\.update\b/g) || []).length;
  const upsertCount = (src.match(/prisma\.billingSnapshot\.upsert\b/g) || []).length;
  const updateManyCount = (src.match(/prisma\.billingSnapshot\.updateMany\b/g) || []).length;
  assert(createCount >= 1, `sync-upsert.ts có ≥1 nhánh create (đo được: ${createCount})`);
  assert(updateCount === 0, `sync-upsert.ts có 0 nhánh update BillingSnapshot (đo được: ${updateCount})`);
  assert(upsertCount === 0, `sync-upsert.ts có 0 nhánh upsert BillingSnapshot (đo được: ${upsertCount})`);
  assert(updateManyCount === 0, `sync-upsert.ts có 0 nhánh updateMany BillingSnapshot (đo được: ${updateManyCount})`);
}

// create call KHÔNG chứa `capturedAt:` (để default @default(now()) hoạt động
// cho dòng mới; dòng cũ chưa từng bị đụng vì 0 update).
{
  if (createFields) {
    assert(!createFields.includes('capturedAt'),
      'create call KHÔNG khai `capturedAt:` (dùng @default(now()) · dòng cũ bất động)');
  }
}

// Schema BillingSnapshot KHÔNG có cột `lastSeenAt` (YAGNI · D141 việc 5 kèm).
// Đo bằng cách trích block model BillingSnapshot { ... }.
{
  const schema = read(SCHEMA);
  const m = schema.match(/model BillingSnapshot \{([\s\S]*?)\n\}/);
  assert(m != null, 'schema có model BillingSnapshot');
  if (m) {
    const body = m[1];
    // Tách field ở đầu dòng.
    const fieldRegex = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s+/gm;
    const names = new Set();
    let mm;
    while ((mm = fieldRegex.exec(body)) !== null) names.add(mm[1]);
    assert(!names.has('lastSeenAt'),
      'BillingSnapshot KHÔNG có cột lastSeenAt (đã có ở GoogleAdsAccount:386-387)');
    // Mặt DƯƠNG: hai cột native V1 tồn tại
    assert(names.has('netCost'), 'BillingSnapshot có cột native `netCost` (V1)');
    assert(names.has('paymentsTotal'), 'BillingSnapshot có cột native `paymentsTotal` (V1)');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// (d) HÀNH VI · chooseSnapshotsToKeep (script dọn)
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n(d) HÀNH VI · chooseSnapshotsToKeep · luật GIỮ');

function mkSnap(id, isoDate, values) {
  return {
    id,
    capturedAt: new Date(isoDate),
    balanceAmount: values.balanceAmount ?? null,
    currentThresholdAmount: values.currentThresholdAmount ?? null,
    hiddenLimitAmount: values.hiddenLimitAmount ?? null,
    totalSpendAmount: values.totalSpendAmount ?? null,
    netCost: values.netCost ?? null,
    paymentsTotal: values.paymentsTotal ?? null,
    paymentMethodType: values.paymentMethodType ?? null,
    paymentMethodLast4: values.paymentMethodLast4 ?? null,
    paymentStatus: values.paymentStatus ?? null,
    billingDate: values.billingDate ?? null,
    // D145 · Wise-frozen · dòng cũ có thể mang giá trị ở đây dù native NULL.
    netCostUsd: values.netCostUsd ?? null,
    paymentsTotalUsd: values.paymentsTotalUsd ?? null,
  };
}

// Dựng chuỗi 3 tháng (7, 8, 9) mỗi tháng 5 snapshot với 4 dòng trùng + 1 dòng
// khác giá trị. Hình dạng THẬT của prod: 108 CID · 950k dòng · 109 bộ khác.
{
  const V_A = { balanceAmount: 100, netCost: 200, paymentsTotal: 150 };
  const V_B = { balanceAmount: 100, netCost: 210, paymentsTotal: 160 }; // đổi
  const rows = [
    mkSnap(1,  '2026-07-01T00:00:00Z', V_A),  // (a) initial
    mkSnap(2,  '2026-07-05T00:00:00Z', V_A),  // trùng ⇒ xoá
    mkSnap(3,  '2026-07-10T00:00:00Z', V_A),  // trùng ⇒ xoá
    mkSnap(4,  '2026-07-15T00:00:00Z', V_B),  // (b) đổi ⇒ giữ
    mkSnap(5,  '2026-07-31T23:00:00Z', V_B),  // (c) cuối tháng 7 (trùng V_B nhưng LÀ last-of-month)
    mkSnap(6,  '2026-08-01T00:00:00Z', V_B),  // trùng ⇒ xoá
    mkSnap(7,  '2026-08-15T00:00:00Z', V_B),  // trùng ⇒ xoá
    mkSnap(8,  '2026-08-31T23:00:00Z', V_B),  // (c) cuối tháng 8 (last-of-month)
    mkSnap(9,  '2026-09-01T00:00:00Z', V_B),  // trùng ⇒ xoá
    mkSnap(10, '2026-09-20T00:00:00Z', V_B),  // (d) latest per CID
  ];
  const keep = chooseSnapshotsToKeep(rows);
  const keepArr = [...keep].sort((a, b) => a - b);
  // Kỳ vọng giữ: 1 (initial), 4 (đổi), 5 (cuối T7), 8 (cuối T8), 10 (latest).
  const expected = [1, 4, 5, 8, 10];
  assert(
    keepArr.length === expected.length && expected.every((e) => keep.has(e)),
    `chuỗi 10 dòng · 3 tháng · giữ đúng [${expected.join(',')}] (đo được [${keepArr.join(',')}])`,
  );
  // ÂM: dòng cuối tháng KHÔNG bị xoá dù trùng V_B với dòng liền trước.
  assert(keep.has(5), 'ÂM · dòng 5 (cuối T7) GIỮ dù trùng V_B với dòng 4');
  assert(keep.has(8), 'ÂM · dòng 8 (cuối T8) GIỮ dù trùng V_B với dòng 7');
  // Đếm tổng xoá
  const del = rows.length - keep.size;
  assert(del === 5, `xoá 5/10 (đo được: ${del})`);
}

// Ca biên
{
  assert(chooseSnapshotsToKeep([]).size === 0, 'mảng rỗng ⇒ set giữ rỗng');
  const single = [mkSnap(1, '2026-07-01T00:00:00Z', { balanceAmount: 1 })];
  const keep1 = chooseSnapshotsToKeep(single);
  assert(keep1.size === 1 && keep1.has(1), 'chỉ 1 snapshot ⇒ giữ chính nó');
}

// ─────────────────────────────────────────────────────────────────────────────
// (d2) D145 · DÒNG MANG TIỀN GIỮ VÔ ĐIỀU KIỆN (hình dạng THẬT của dòng cũ)
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n(d2) D145 · vế "dòng mang tiền ⇒ giữ vô điều kiện"');

// isMoneyBearing
{
  assert(isMoneyBearing({}) === false, 'isMoneyBearing({}) = false');
  assert(isMoneyBearing({ netCostUsd: null, paymentsTotalUsd: null }) === false,
    'isMoneyBearing(cả 2 NULL) = false');
  assert(isMoneyBearing({ netCostUsd: 100, paymentsTotalUsd: null }) === true,
    'isMoneyBearing(netCostUsd non-null) = true');
  assert(isMoneyBearing({ netCostUsd: null, paymentsTotalUsd: 50 }) === true,
    'isMoneyBearing(paymentsTotalUsd non-null) = true');
  assert(isMoneyBearing({ netCostUsd: 0 }) === true,
    'isMoneyBearing(netCostUsd=0) = true (0 khác NULL)');
}

// DƯƠNG hành vi (E20 · hình dạng THẬT của dòng cũ prod):
// native đều NULL (D79 không backfill), *Usd có giá trị và ĐỔI giữa 2 dòng
// liền kề — đây là chuyển động tiền của quá khứ. Cả hai dòng phải GIỮ.
{
  // Hình dạng dòng cũ trước FIX-2: native NULL 100%, *Usd có giá trị.
  const rowsBefore = [
    mkSnap(101, '2026-05-01T00:00:00Z', {
      // native đều NULL
      netCostUsd: 1000, paymentsTotalUsd: 800,
    }),
    mkSnap(102, '2026-05-02T00:00:00Z', {
      // native vẫn NULL (LPP chưa gửi trường native cho snapshot cũ)
      netCostUsd: 1050, paymentsTotalUsd: 850, // *Usd ĐỔI = tiền chuyển động
    }),
    mkSnap(103, '2026-05-03T00:00:00Z', {
      netCostUsd: 1100, paymentsTotalUsd: 900,
    }),
  ];
  const keep = chooseSnapshotsToKeep(rowsBefore);
  // Trước FIX-2: (a)+(d)+(c) chỉ giữ 101 (initial+cuối T5) + 103 (latest) = 2;
  // 102 bị coi là "trùng" (vì sameBusinessValues so bằng native, cả 3 dòng native NULL đều nhau) ⇒ XOÁ.
  // Sau FIX-2: vế (e) giữ CẢ 3 vì cả 3 mang tiền ⇒ 0 dòng mang tiền bị xoá.
  assert(keep.has(101) && keep.has(102) && keep.has(103),
    `D145 · cả 3 dòng có netCostUsd non-null đều GIỮ (đo: keep=[${[...keep].sort().join(',')}])`);
  // ÂM: 0 dòng mang tiền bị loại
  const moneyBearingDeleted = rowsBefore.filter((r) => !keep.has(r.id) && isMoneyBearing(r));
  assert(moneyBearingDeleted.length === 0,
    `ÂM · 0 dòng mang tiền bị xoá (đo: ${moneyBearingDeleted.length})`);
}

// Ca hỗn hợp: chuỗi có dòng mang tiền và dòng không mang tiền
{
  const rows = [
    mkSnap(201, '2026-06-01T00:00:00Z', { balanceAmount: 10 }),                   // không mang tiền (không native, không *Usd)
    mkSnap(202, '2026-06-05T00:00:00Z', { balanceAmount: 10 }),                   // trùng, không mang tiền ⇒ XOÁ
    mkSnap(203, '2026-06-10T00:00:00Z', { balanceAmount: 10, netCostUsd: 500 }),  // trùng native NHƯNG mang tiền ⇒ GIỮ (vế e)
    mkSnap(204, '2026-06-15T00:00:00Z', { balanceAmount: 10 }),                   // trùng, không mang tiền ⇒ XOÁ
    mkSnap(205, '2026-06-30T23:00:00Z', { balanceAmount: 10 }),                   // (c) cuối T6 + (d) latest
  ];
  const keep = chooseSnapshotsToKeep(rows);
  const expected = new Set([201, 203, 205]);
  const keepArr = [...keep].sort((a, b) => a - b);
  assert(keep.size === expected.size && [...expected].every((e) => keep.has(e)),
    `D145 · giữ [201, 203, 205] · 203 vì mang tiền · 202/204 xoá (đo: [${keepArr.join(',')}])`);
  // ÂM: dòng 203 (mang tiền, trùng native với 201/202/204) VẪN nằm trong tập giữ
  assert(keep.has(203),
    'ÂM · dòng mang tiền GIỮ dù native trùng với dòng liền trước (vế e thắng vế b)');
}

// ─────────────────────────────────────────────────────────────────────────────
// (e) DƯƠNG · migration CHỈ THÊM · ÂM · 0 DROP / 0 ALTER … TYPE
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n(e) MIGRATION · chỉ ADD COLUMN');

{
  const sql = read(MIGRATION);
  // DƯƠNG: có 2 ADD COLUMN cho netCost + paymentsTotal. Neo VỊ TRÍ bằng
  // search() + regex có `"..."` quote đóng (KHÔNG dùng `\b` sau `"` — `"` là
  // non-word, `\b` không match).
  const addNetCostIdx = sql.search(/ADD COLUMN\s+"netCost"\s+DECIMAL/);
  const addPaymentsIdx = sql.search(/ADD COLUMN\s+"paymentsTotal"\s+DECIMAL/);
  assert(addNetCostIdx >= 0, 'migration có ADD COLUMN "netCost"');
  assert(addPaymentsIdx >= 0, 'migration có ADD COLUMN "paymentsTotal"');
  // ÂM: 0 DROP · 0 ALTER … TYPE · 0 TRUNCATE
  const dropCount = (sql.match(/\bDROP\b/gi) || []).length;
  const alterTypeCount = (sql.match(/ALTER\s+COLUMN[^;]*\bTYPE\b/gi) || []).length;
  const truncateCount = (sql.match(/\bTRUNCATE\b/gi) || []).length;
  assert(dropCount === 0, `ÂM · 0 DROP trong migration (đo được: ${dropCount})`);
  assert(alterTypeCount === 0, `ÂM · 0 ALTER COLUMN … TYPE (đo được: ${alterTypeCount})`);
  assert(truncateCount === 0, `ÂM · 0 TRUNCATE (đo được: ${truncateCount})`);
  // ÂM · CHỈ có ALTER TABLE, không có CREATE TABLE / DROP INDEX / RENAME
  const renameCount = (sql.match(/\bRENAME\b/gi) || []).length;
  assert(renameCount === 0, `ÂM · 0 RENAME (đo được: ${renameCount})`);
}

// ─────────────────────────────────────────────────────────────────────────────
// UI · take:10 + lối "xem tất cả" (D140 luật 3)
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n(f) UI · CID page take:10 + xem tất cả');

{
  const src = read(CID_PAGE);
  // Không nên còn `take: 24` bất kỳ đâu trong file này.
  assert(!/take:\s*24\b/.test(src), 'CID page KHÔNG còn `take: 24` (đã đổi)');
  assert(/take:\s*snapshotsTake\b/.test(src), 'CID page dùng biến `snapshotsTake` (10 hoặc 500)');
  assert(/snapshotsTake\s*=\s*showAllSnapshots\s*\?\s*500\s*:\s*10\b/.test(src),
    'snapshotsTake = showAllSnapshots ? 500 : 10 (mặc định 10 · D140 luật 3)');
  assert(/snapshots\s*===\s*['"]all['"]/.test(src),
    'query `?snapshots=all` bật showAll');
}

{
  const table = read(SNAPSHOT_TABLE);
  assert(/10 lần thay đổi gần nhất/.test(table),
    'nhãn "10 lần thay đổi gần nhất" (KHÔNG phải "lần sync")');
  assert(/Xem tất cả/.test(table), 'nút "Xem tất cả" hiện khi !showingAll');
}

// ─────────────────────────────────────────────────────────────────────────────
// SCRIPT DỌN · dry-run mặc định
// ─────────────────────────────────────────────────────────────────────────────
console.log('\n(g) SCRIPT DỌN · dry-run mặc định · execute qua cờ tường minh');

{
  const src = read(SCRIPT_DEDUPE);
  assert(/const execute\s*=\s*args\.includes\(\s*['"]--execute['"]\s*\)/.test(src),
    'script đọc cờ `--execute` (mặc định false ⇒ dry-run)');
  // ÂM: KHÔNG có deleteMany chạy bên ngoài nhánh `if (execute ...)`.
  const stripped = stripComments(src);
  // Tất cả deleteMany phải nằm sau chuỗi `if (execute` (kiểm cú pháp thô)
  const deleteIdx = stripped.indexOf('deleteMany');
  const execGuardIdx = stripped.indexOf('if (execute');
  assert(deleteIdx > execGuardIdx && execGuardIdx > 0,
    'deleteMany nằm SAU nhánh `if (execute ...)` (dry-run KHÔNG xoá)');
  // Có in cả bảng per CID và TỔNG (đo bằng sự hiện diện chuỗi 'TỔNG')
  assert(/TỔNG/.test(src), 'script in dòng TỔNG (per-CID + tổng cộng · D141)');
  // D145 · script phải in 3 con số kiểm và tự chặn --execute khi số ① ≠ 0
  assert(/sumMoneyBearingDeleted/.test(src),
    'D145 · script đếm sumMoneyBearingDeleted (con số ①)');
  assert(/sumMonthEndpointsKept/.test(src) && /sumMonthPairsInData/.test(src),
    'D145 · script đếm sumMonthEndpointsKept vs sumMonthPairsInData (con số ②)');
  assert(/sumZeroKeepCids/.test(src),
    'D145 · script đếm sumZeroKeepCids (con số ③)');
  // 🟥 script TỰ CHẶN --execute khi money-bearing-deleted > 0 (D145 · người vận
  // hành không phải người canh). Đo: có `process.exit` sau kiểm sumMoneyBearing.
  const chanIdx = stripped.search(/if\s*\(\s*execute\s*&&\s*sumMoneyBearingDeleted\s*>\s*0\s*\)/);
  assert(chanIdx >= 0,
    'D145 · script TỰ CHẶN --execute khi sumMoneyBearingDeleted > 0');
  // ÂM · nhánh chặn phải gọi process.exit BÊN TRONG cùng block. Đo bằng khoá:
  // (a) `process.exit` xuất hiện sau `chanIdx`
  // (b) xuất hiện TRƯỚC lời gọi `deleteMany` kế tiếp — nếu không thì delete
  //     lọt qua cả khi money-bearing bị xoá
  const exitAfterChan = stripped.indexOf('process.exit', chanIdx);
  const deleteAfterChan = stripped.indexOf('deleteMany', chanIdx);
  assert(exitAfterChan > chanIdx && exitAfterChan < deleteAfterChan,
    `D145 · process.exit xuất hiện SAU chan block và TRƯỚC deleteMany kế (chan=${chanIdx} · exit=${exitAfterChan} · nextDelete=${deleteAfterChan})`);
}

// ─────────────────────────────────────────────────────────────────────────────
console.log('');
console.log('==================================');
console.log(`  ${pass} pass / ${fail} fail`);
console.log('==================================');
