// project-cockpit · Phase B (2026-08-10) — N1 fix guard.
//
// BUG N1 (đã ship rồi Jason chặn trước khi push):
//   sync-upsert.ts nhánh UPDATE của accountStatementPeriod.upsert ghi
//   `campaigns: periodCampaigns ?? Prisma.DbNull`. Ext v1.0.214 (chưa reload
//   sau ship v1.0.215) gửi billingAccounting KHÔNG có key `campaigns`/`cards`
//   → `periodCampaigns` = null → ghi `Prisma.DbNull` → NULL hoá cột mà lượt
//   sync trước từ v1.0.215 vừa ghi. Suốt rollout, mỗi profile chưa reload là
//   một lượt XOÁ — triệt tiêu chính lý do chọn D14 (a) vì dữ liệu KHÔNG
//   backfill được.
//
// FIX: UPDATE dùng spread null-omit (`...periodJsonUpdate`); key vắng khỏi
//   `periodJsonUpdate` ⇒ Prisma UPDATE bỏ qua cột đó ⇒ giữ nguyên dữ liệu cũ.
//   CREATE giữ `Prisma.DbNull` fallback vì row mới không có prior data.
//
// Tiền lệ cùng repo: account-store.js:44-51 saveDetail null-omit vì lý do y hệt
// ("KHÔNG wipe prior data khi partial fetch fail").
//
// Kết cấu (2 lớp — mirror pattern workspace-resolution-parity.test.mjs):
//   §0 SOURCE-TRUTH GUARD    · đọc sync-upsert.ts thật, assert bằng regex
//                              (đây là LỚP DUY NHẤT tính bằng chứng)
//   §1 SIMULATION MIRROR     · mô phỏng 2-round upsert BAD vs GOOD
//                              (guard hồi quy, không thay bằng chứng §0)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, '..', 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ cockpit-b · period JSON null-omit — chống bug N1 (ext cũ XOÁ dữ liệu)');

// ═════════════════════════════════════════════════════════════════════════
// §0 · SOURCE-TRUTH GUARD — đọc sync-upsert.ts thật
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ §0 · source-truth guard — kiểm sync-upsert.ts thật');

const src = readFileSync(join(SRC, 'lib', 'sync-upsert.ts'), 'utf8');

// Trích block accountStatementPeriod.upsert
const upsertStart = src.indexOf('prisma.accountStatementPeriod.upsert');
assert(upsertStart > 0, 'tìm được prisma.accountStatementPeriod.upsert');

// Tìm dấu `}` đóng của lời gọi upsert (depth-1 từ dấu `(` đầu tiên)
let upsertEnd = upsertStart;
let depth = 0;
const openParen = src.indexOf('(', upsertStart);
for (let i = openParen; i < src.length; i++) {
  if (src[i] === '(') depth++;
  else if (src[i] === ')') { depth--; if (depth === 0) { upsertEnd = i; break; } }
}
assert(upsertEnd > upsertStart, `trích được block upsert (${upsertEnd - upsertStart} ký tự)`);
const upsertBlock = src.slice(upsertStart, upsertEnd);

// Tách update: { ... } và create: { ... }
function extractObject(block, key) {
  const kIdx = block.indexOf(key + ': {');
  if (kIdx < 0) return null;
  const openBrace = block.indexOf('{', kIdx);
  let d = 0;
  for (let i = openBrace; i < block.length; i++) {
    if (block[i] === '{') d++;
    else if (block[i] === '}') { d--; if (d === 0) return block.slice(openBrace, i + 1); }
  }
  return null;
}
const updateBlock = extractObject(upsertBlock, 'update');
const createBlock = extractObject(upsertBlock, 'create');
assert(!!updateBlock, 'trích được update: { ... }');
assert(!!createBlock, 'trích được create: { ... }');

// ─── UPDATE nhánh: KHÔNG được có `campaigns/cards: X ?? Prisma.DbNull` ─
// Regex cho phép mọi ký tự (kể cả ngoặc, chấm, dấu ngoặc kép) giữa `campaigns:`
// và `?? Prisma.DbNull` để bắt cả 2 mẫu bug:
//   campaigns: periodCampaigns ?? Prisma.DbNull                 (bug bản 1)
//   campaigns: (periodJsonUpdate.campaigns ?? Prisma.DbNull)   (bug bản 2, muta)
const bugCampaigns = /campaigns\s*:\s*[^,{}\n]*\?\?\s*Prisma\.DbNull/.test(updateBlock);
const bugCards     = /cards\s*:\s*[^,{}\n]*\?\?\s*Prisma\.DbNull/.test(updateBlock);
assert(!bugCampaigns, 'UPDATE KHÔNG có `campaigns: X ?? Prisma.DbNull` (bug N1, bất kỳ mẫu)');
assert(!bugCards,     'UPDATE KHÔNG có `cards: X ?? Prisma.DbNull` (bug N1, bất kỳ mẫu)');

// ─── UPDATE nhánh: PHẢI có spread null-omit ─
const hasSpread = /\.\.\.periodJsonUpdate/.test(updateBlock);
assert(hasSpread, 'UPDATE có `...periodJsonUpdate` (null-omit spread)');

// ─── CREATE nhánh: giữ Prisma.DbNull fallback ─
const createHasDbNullCampaigns = /campaigns\s*:\s*Array\.isArray\([^)]+\)[\s\S]*?Prisma\.DbNull/.test(createBlock);
const createHasDbNullCards     = /cards\s*:\s*Array\.isArray\([^)]+\)[\s\S]*?Prisma\.DbNull/.test(createBlock);
assert(createHasDbNullCampaigns, 'CREATE có `campaigns: Array.isArray(...) ? ... : Prisma.DbNull`');
assert(createHasDbNullCards,     'CREATE có `cards: Array.isArray(...) ? ... : Prisma.DbNull`');

// ─── periodJsonUpdate builder: dùng Array.isArray (không `.length > 0`) ─
// N3 decision: `[]` (kỳ rỗng thật) khác undefined (ext cũ), cả 2 phải xử lý riêng.
const builderStart = src.indexOf('const periodJsonUpdate');
assert(builderStart > 0, 'tìm được `const periodJsonUpdate`');
// Trích từ `const periodJsonUpdate` tới `.accountStatementPeriod.upsert(` để
// bao đủ 3 if-block Array.isArray của campaigns, cards và transactions.
const builderEnd = src.indexOf('prisma.accountStatementPeriod.upsert', builderStart);
const builderBlock = src.slice(builderStart, builderEnd);
const hasLengthCheck = /\.length\s*>\s*0/.test(builderBlock);
assert(!hasLengthCheck, 'periodJsonUpdate builder KHÔNG check `.length > 0` (N3: `[]` khác undefined)');
assert(/Array\.isArray\s*\(\s*rawPeriodCampaigns\s*\)/.test(builderBlock), 'builder có `Array.isArray(rawPeriodCampaigns)`');
assert(/Array\.isArray\s*\(\s*rawPeriodCards\s*\)/.test(builderBlock),     'builder có `Array.isArray(rawPeriodCards)`');

// ─── N1-tx · UPDATE nhánh: KHÔNG được có `transactions: <X>` trực tiếp ─
// Trước fix vòng nhỏ 2026-08-10, UPDATE ghi `transactions: periodTxJson`
// (periodTxJson = null khi ext không gửi tx) ⇒ Prisma Json? + JS null ⇒ ghi
// `'null'::jsonb` HOẶC SQL NULL (tuỳ Prisma) ⇒ XOÁ dữ liệu lịch sử.
// Fix: transactions đi qua `...periodJsonUpdate` spread; UPDATE KHÔNG còn key
// `transactions:` trực tiếp trong nhánh update.
const hasDirectTxInUpdate = /^\s*transactions\s*:/m.test(updateBlock);
assert(!hasDirectTxInUpdate,
  'UPDATE KHÔNG có `transactions:` trực tiếp (N1-tx: đi qua `...periodJsonUpdate` null-omit)');

// ─── N1-tx · CREATE nhánh: transactions cùng shape với campaigns/cards ─
const createHasDbNullTx = /transactions\s*:\s*Array\.isArray\([^)]+\)[\s\S]*?Prisma\.DbNull/.test(createBlock);
assert(createHasDbNullTx,
  'CREATE có `transactions: Array.isArray(...) ? ... : Prisma.DbNull` (N1-tx)');

// ─── N1-tx · builder có Array.isArray(rawPeriodTransactions) ─
assert(/Array\.isArray\s*\(\s*rawPeriodTransactions\s*\)/.test(builderBlock),
  'builder có `Array.isArray(rawPeriodTransactions)` (N1-tx)');

// ─── N1-tx · builder giữ cap 100 (parity jsonStr cũ) ─
assert(/rawPeriodTransactions\.slice\s*\(\s*0\s*,\s*100\s*\)/.test(builderBlock),
  'builder cap `rawPeriodTransactions.slice(0, 100)` (parity với jsonStr(item.transactions, 100) cũ)');

// ─── N1-tx · KHÔNG còn `const periodTx` / `const periodTxJson` cũ ─
// jsonStr + JSON.parse round-trip đã đi vào lịch sử — thay bằng slice trực tiếp.
assert(!/const\s+periodTx\b/.test(src),
  'KHÔNG còn `const periodTx = jsonStr(item.transactions, 100)` (thay bằng builder null-omit)');
assert(!/const\s+periodTxJson\b/.test(src),
  'KHÔNG còn `const periodTxJson = ... JSON.parse(...)` (thay bằng builder null-omit)');

// ═════════════════════════════════════════════════════════════════════════
// §1 · SIMULATION MIRROR — mô phỏng 2 lượt upsert · BAD vs GOOD
// ═════════════════════════════════════════════════════════════════════════
console.log('\n▪ §1 · mô phỏng 2 lượt upsert · BAD (?? DbNull) vs GOOD (null-omit)');

// Marker để phân biệt SQL NULL (từ Prisma.DbNull) và mảng thật.
const DB_NULL = Symbol('Prisma.DbNull');

// MockRow mô phỏng đúng semantic Prisma UPDATE: field VẮNG MẶT khỏi object
// UPDATE ⇒ giữ nguyên. Field có mặt (kể cả DbNull) ⇒ ghi đè.
class MockRow {
  constructor() { this.data = null; }
  upsert(updateObj, createObj) {
    if (this.data) {
      for (const k of Object.keys(updateObj)) this.data[k] = updateObj[k];
    } else {
      this.data = { ...createObj };
    }
  }
}

// ─── BAD (bug pre-fix): campaigns: X ?? DbNull cả ở UPDATE và CREATE ─
function bad_buildUpdate(ba) {
  const raw = (ba || {}).campaigns;
  const c = Array.isArray(raw) && raw.length > 0 ? raw : null;
  const rawCards = (ba || {}).cards;
  const cc = Array.isArray(rawCards) && rawCards.length > 0 ? rawCards : null;
  return { campaigns: c ?? DB_NULL, cards: cc ?? DB_NULL };
}
function bad_buildCreate(ba) { return bad_buildUpdate(ba); }

// ─── GOOD (post-fix): UPDATE null-omit; CREATE DbNull fallback ─
function good_buildUpdate(ba) {
  const out = {};
  const raw = (ba || {}).campaigns;
  const rawCards = (ba || {}).cards;
  if (Array.isArray(raw))      out.campaigns = raw;
  if (Array.isArray(rawCards)) out.cards     = rawCards;
  return out;
}
function good_buildCreate(ba) {
  const raw = (ba || {}).campaigns;
  const rawCards = (ba || {}).cards;
  return {
    campaigns: Array.isArray(raw)      ? raw      : DB_NULL,
    cards:     Array.isArray(rawCards) ? rawCards : DB_NULL,
  };
}

const CAMPAIGNS = [{ id: 'c1', name: 'Camp1', cost: 100 }];
const CARDS     = [{ brand: 'VISA', last4: '1234', lastSeen: '2026-08-01' }];
const payloadNew   = { campaigns: CAMPAIGNS, cards: CARDS };  // ext v1.0.215
const payloadOld   = {};                                       // ext v1.0.214
const payloadEmpty = { campaigns: [], cards: [] };             // ext v1.0.215 kỳ rỗng thật

// ─── BAD: R1 CREATE có data · R2 UPDATE ext cũ → cột XOÁ về DbNull ─
{
  const row = new MockRow();
  row.upsert(bad_buildUpdate(payloadNew), bad_buildCreate(payloadNew));
  assert(row.data.campaigns === CAMPAIGNS, 'BAD · R1 CREATE (ext mới): cột campaigns có data');
  row.upsert(bad_buildUpdate(payloadOld), bad_buildCreate(payloadOld));
  assert(row.data.campaigns === DB_NULL, 'BAD · R2 UPDATE (ext cũ): cột campaigns XOÁ về DbNull (bug N1 tái hiện)');
  assert(row.data.cards === DB_NULL,     'BAD · R2 UPDATE (ext cũ): cột cards XOÁ về DbNull');
}

// ─── GOOD: R1 CREATE · R2 UPDATE ext cũ → cột GIỮ NGUYÊN ─
{
  const row = new MockRow();
  row.upsert(good_buildUpdate(payloadNew), good_buildCreate(payloadNew));
  assert(row.data.campaigns === CAMPAIGNS, 'GOOD · R1 CREATE: cột campaigns có data');
  assert(row.data.cards === CARDS,         'GOOD · R1 CREATE: cột cards có data');
  row.upsert(good_buildUpdate(payloadOld), good_buildCreate(payloadOld));
  assert(row.data.campaigns === CAMPAIGNS, 'GOOD · R2 UPDATE (ext cũ): cột campaigns GIỮ NGUYÊN (fix N1)');
  assert(row.data.cards === CARDS,         'GOOD · R2 UPDATE (ext cũ): cột cards GIỮ NGUYÊN');
}

// ─── GOOD · N3 · kỳ rỗng THẬT: `[]` phải ghi đè cột về `[]` ─
{
  const row = new MockRow();
  row.upsert(good_buildUpdate(payloadNew), good_buildCreate(payloadNew));
  row.upsert(good_buildUpdate(payloadEmpty), good_buildCreate(payloadEmpty));
  const isEmptyArr = Array.isArray(row.data.campaigns) && row.data.campaigns.length === 0;
  assert(isEmptyArr, 'GOOD · N3 · R2 UPDATE `[]`: cột campaigns GHI ĐÈ về `[]` (kỳ rỗng thật, khác undefined)');
}

// ─── GOOD · CREATE với ext cũ: DbNull đúng (row mới, không có prior data) ─
{
  const row = new MockRow();
  row.upsert(good_buildUpdate(payloadOld), good_buildCreate(payloadOld));
  assert(row.data.campaigns === DB_NULL, 'GOOD · CREATE (ext cũ): DbNull đúng (row mới không có prior data)');
}

// ═════════════════════════════════════════════════════════════════════════
// §1b · MIRROR N1-tx — transactions null-omit (vòng nhỏ 2026-08-10)
// ═════════════════════════════════════════════════════════════════════════
// 🟨 PHÒNG NGỪA · đo prod 2026-08-10: mat_tx=0/58. Bug chưa từng nổ ⇒ mirror
//   §1b KHÔNG phải bằng chứng, chỉ là tài liệu sống + guard hồi quy. Bằng chứng
//   chính nằm ở §0 đọc source thật.
//
// Path payload transactions KHÁC campaigns/cards:
//   - LPP sync-client.js:334 · `transactions: acc.transactions ?? null` gửi
//     ở top-level payload (NGOÀI billingAccounting), khác `campaigns/cards`
//     (trong billingAccounting).
//   - LPP defense tại sync-client.js:217 (`.length` guard) đảm bảo
//     `payload.transactions` = null HOẶC mảng THẬT (không có [] leak).
//   - Server sink cần đối xử cả 2: null ⇒ null-omit UPDATE, mảng ⇒ ghi.
console.log('\n▪ §1b · mô phỏng 2 lượt upsert · transactions · BAD vs GOOD');

function bad_tx_buildUpdate(payload) {
  // BAD pre-fix (thực tế cũ): jsonStr(item.transactions, 100) + JSON.parse round-trip
  // ⇒ ra null khi payload.transactions == null ⇒ ghi thẳng vào UPDATE.
  const raw = payload.transactions;
  const tx = Array.isArray(raw) ? raw.slice(0, 100) : null;
  return { transactions: tx ?? DB_NULL };
}
function bad_tx_buildCreate(payload) { return bad_tx_buildUpdate(payload); }

function good_tx_buildUpdate(payload) {
  // GOOD post-fix: null-omit spread. Chỉ Array.isArray mới nhét key vào object.
  const out = {};
  const raw = payload.transactions;
  if (Array.isArray(raw)) out.transactions = raw.slice(0, 100);
  return out;
}
function good_tx_buildCreate(payload) {
  const raw = payload.transactions;
  return {
    transactions: Array.isArray(raw) ? raw.slice(0, 100) : DB_NULL,
  };
}

// 40 giao dịch mẫu (dưới cap 100 nên KHÔNG bị cắt — assert giữ nguyên 40).
const TX_40 = Array.from({ length: 40 }, (_, i) => ({
  text: `tx${i}`, amount: -10, date: '2026-08-01', type: 'Automatic payment', success: true,
}));
const payloadTxNew = { transactions: TX_40 };  // ext v1.0.215 tốt
const payloadTxOld = {};                         // ext v1.0.214 HOẶC RPC tx-fail (LPP filter [] tại :217)

// ─── BAD (bug tái hiện): R1 CREATE 40 tx · R2 UPDATE ext cũ → cột XOÁ ─
{
  const row = new MockRow();
  row.upsert(bad_tx_buildUpdate(payloadTxNew), bad_tx_buildCreate(payloadTxNew));
  assert(Array.isArray(row.data.transactions) && row.data.transactions.length === 40,
    'BAD · R1 CREATE (ext mới): cột transactions có 40 tx');
  row.upsert(bad_tx_buildUpdate(payloadTxOld), bad_tx_buildCreate(payloadTxOld));
  assert(row.data.transactions === DB_NULL,
    'BAD · R2 UPDATE (ext cũ): cột transactions XOÁ về DbNull (bug tái hiện — chính là cái N1-tx phòng ngừa)');
}

// ─── GOOD (post-fix): R1 CREATE 40 tx · R2 UPDATE ext cũ → cột GIỮ 40 tx ─
{
  const row = new MockRow();
  row.upsert(good_tx_buildUpdate(payloadTxNew), good_tx_buildCreate(payloadTxNew));
  assert(Array.isArray(row.data.transactions) && row.data.transactions.length === 40,
    'GOOD · R1 CREATE: cột transactions có 40 tx');
  row.upsert(good_tx_buildUpdate(payloadTxOld), good_tx_buildCreate(payloadTxOld));
  assert(Array.isArray(row.data.transactions) && row.data.transactions.length === 40,
    'GOOD · R2 UPDATE (ext cũ): cột transactions GIỮ NGUYÊN 40 (fix N1-tx)');
}

// ─── GOOD · CREATE với ext cũ: DbNull đúng (row mới, không có prior data) ─
{
  const row = new MockRow();
  row.upsert(good_tx_buildUpdate(payloadTxOld), good_tx_buildCreate(payloadTxOld));
  assert(row.data.transactions === DB_NULL,
    'GOOD · CREATE (ext cũ): transactions DbNull (row mới không có prior data)');
}

// ─── GOOD · cap 100 · payload gửi 150 tx ⇒ cột chỉ lưu 100 (parity jsonStr cũ) ─
{
  const TX_150 = Array.from({ length: 150 }, (_, i) => ({ text: `tx${i}`, amount: -1 }));
  const row = new MockRow();
  row.upsert(
    good_tx_buildUpdate({ transactions: TX_150 }),
    good_tx_buildCreate({ transactions: TX_150 }),
  );
  assert(Array.isArray(row.data.transactions) && row.data.transactions.length === 100,
    'GOOD · CREATE cap 100: 150 tx ⇒ lưu 100 (parity với jsonStr(item.transactions, 100))');
}

console.log(`\n→ cockpit-b-period-null-omit.test: ${pass} pass, ${fail} fail`);
