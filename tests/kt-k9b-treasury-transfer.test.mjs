// K9b · SỔ KÝ QUỸ 2 CHÂN · SOURCE-TRUTH + BEHAVIORAL GUARD (D32 · D41 · D42 · §K.2)
//
// 7 MỆNH ĐỀ (V7 §K9b):
//   M1: Prisma model TreasuryAccount + TreasuryTransfer TỒN TẠI + shape đúng (schema.prisma + migration).
//   M2: compute-fx-diff.mjs HÀNH VI · 4 case (D42):
//        (a) đủ transfer, đủ rate ⇒ gFxDiffVnd = number + gCanCompute=true
//        (b) thiếu rate lịch sử ⇒ null + gCanCompute=false + missingRateCurrencies chứa currency
//        (c) rate=null nhưng cùng currency ⇒ 0 contribVnd (không FX)
//        (d) mutation rate SAI hướng ⇒ gFxDiffVnd sai HƯỚNG dự đoán (E13/E23 · đột biến 2 chiều)
//   M3: custody-reconciliation wire — hSwallowsG=true khi gFxDiffVnd=null; false khi có số.
//        page.tsx PHẢI import computeFxDiff + gọi thật (E20 · 0 delta không chứng minh có dùng).
//   M4: API /api/treasury/accounts gate `checkApiRole('FOUNDER')` (POST/PATCH/DELETE) + LEADER (GET).
//   M5: API /api/treasury/transfers gate + kiểm 2 account cùng workspace + rate ↔ currency ràng buộc.
//   M6: UI ReconciliationWorkspace hiện (g) số thay nhãn "chưa đo được" khi có gFxDiffVnd.
//        + 2 tab TreasuryAccountLedger + TreasuryTransferLedger có mặt.
//   M7: CẤM hằng tỷ giá trong file mới (K9a landmine 2 guard giữ nguyên · K9b không mở thêm).
//        + CẤM prompt/confirm native (D92b) + CẤM import chéo _components/ (K9a landmine 4).

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeFxDiff } from '../src/lib/treasury/compute-fx-diff.mjs';
import { computeReconciliation } from '../src/lib/treasury/custody-reconciliation.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

const SCHEMA = join(ROOT, 'prisma', 'schema.prisma');
const MIGRATION_DIR = join(ROOT, 'prisma', 'migrations', '20260820100000_kt_k9b_treasury_transfer');
const MIGRATION_SQL = join(MIGRATION_DIR, 'migration.sql');
const FX_DIFF_MJS = join(SRC, 'lib', 'treasury', 'compute-fx-diff.mjs');
const FX_DIFF_DMTS = join(SRC, 'lib', 'treasury', 'compute-fx-diff.d.mts');
const RECON_PAGE = join(SRC, 'app', '(dash)', 'treasury', 'reconciliation', 'page.tsx');
const RECON_WORKSPACE = join(SRC, 'app', '(dash)', 'treasury', 'reconciliation', 'ReconciliationWorkspace.tsx');
const ACCOUNTS_ROUTE = join(SRC, 'app', 'api', 'treasury', 'accounts', 'route.ts');
const ACCOUNTS_ID_ROUTE = join(SRC, 'app', 'api', 'treasury', 'accounts', '[id]', 'route.ts');
const TRANSFERS_ROUTE = join(SRC, 'app', 'api', 'treasury', 'transfers', 'route.ts');
const TRANSFERS_ID_ROUTE = join(SRC, 'app', 'api', 'treasury', 'transfers', '[id]', 'route.ts');
const ACCOUNT_LEDGER = join(SRC, 'app', '(dash)', 'treasury', 'reconciliation', '_client', 'TreasuryAccountLedger.tsx');
const TRANSFER_LEDGER = join(SRC, 'app', '(dash)', 'treasury', 'reconciliation', '_client', 'TreasuryTransferLedger.tsx');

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

console.log('\n▶ kt/K9b · SỔ KÝ QUỸ 2 CHÂN · source-truth + behavioral guard');

const schemaRaw = readFileSync(SCHEMA, 'utf8');
const migrationSqlRaw = readFileSync(MIGRATION_SQL, 'utf8');
const fxDiffRaw = readFileSync(FX_DIFF_MJS, 'utf8');
const fxDiffSrc = stripComments(fxDiffRaw);
const fxDiffDmtsRaw = readFileSync(FX_DIFF_DMTS, 'utf8');
const reconPageRaw = readFileSync(RECON_PAGE, 'utf8');
const reconPageSrc = stripComments(reconPageRaw);
const reconWorkspaceRaw = readFileSync(RECON_WORKSPACE, 'utf8');
const reconWorkspaceSrc = stripComments(reconWorkspaceRaw);
const accountsRouteSrc = stripComments(readFileSync(ACCOUNTS_ROUTE, 'utf8'));
const accountsIdRouteSrc = stripComments(readFileSync(ACCOUNTS_ID_ROUTE, 'utf8'));
const transfersRouteSrc = stripComments(readFileSync(TRANSFERS_ROUTE, 'utf8'));
const transfersIdRouteSrc = stripComments(readFileSync(TRANSFERS_ID_ROUTE, 'utf8'));
const accountLedgerRaw = readFileSync(ACCOUNT_LEDGER, 'utf8');
const accountLedgerSrc = stripComments(accountLedgerRaw);
const transferLedgerRaw = readFileSync(TRANSFER_LEDGER, 'utf8');
const transferLedgerSrc = stripComments(transferLedgerRaw);

// ─── M1: Prisma model TreasuryAccount + TreasuryTransfer ────────────────
console.log('\n▪ M1 · Prisma model TreasuryAccount + TreasuryTransfer + Workspace relations');

assert(/model\s+TreasuryAccount\s*\{/.test(schemaRaw), 'M1.1 · schema.prisma có model TreasuryAccount');
assert(/model\s+TreasuryTransfer\s*\{/.test(schemaRaw), 'M1.2 · schema.prisma có model TreasuryTransfer');
assert(/treasuryAccounts\s+TreasuryAccount\[\]/.test(schemaRaw), 'M1.3 · Workspace relation treasuryAccounts');
assert(/treasuryTransfers\s+TreasuryTransfer\[\]/.test(schemaRaw), 'M1.4 · Workspace relation treasuryTransfers');
// D41 · kind là String (TEXT), KHÔNG CHECK constraint → không có enum trong schema.
assert(/model\s+TreasuryAccount[\s\S]*?kind\s+String/.test(schemaRaw), 'M1.5 · TreasuryAccount.kind là String (D41 · MỞ)');
// @@unique([workspaceId, kind, name])
assert(/@@unique\(\[workspaceId,\s*kind,\s*name\]\)/.test(schemaRaw), 'M1.6 · @@unique([workspaceId,kind,name]) chống trùng');
// Transfer 2-chân: fromAccountId + toAccountId + rate + fee
assert(/TreasuryTransfer[\s\S]*?fromAccountId\s+Int/.test(schemaRaw), 'M1.7 · TreasuryTransfer.fromAccountId');
assert(/TreasuryTransfer[\s\S]*?toAccountId\s+Int/.test(schemaRaw), 'M1.8 · TreasuryTransfer.toAccountId');
assert(/TreasuryTransfer[\s\S]*?rate\s+Decimal\?/.test(schemaRaw), 'M1.9 · TreasuryTransfer.rate nullable (same-currency)');
assert(/TreasuryTransfer[\s\S]*?fee\s+Decimal\?/.test(schemaRaw), 'M1.10 · TreasuryTransfer.fee nullable (D42 dạng b)');
// Migration file exists + tạo CREATE TABLE
assert(existsSync(MIGRATION_SQL), 'M1.11 · migration file 20260820100000_kt_k9b_treasury_transfer/migration.sql');
assert(/CREATE\s+TABLE\s+"TreasuryAccount"/i.test(migrationSqlRaw), 'M1.12 · migration CREATE TABLE TreasuryAccount');
assert(/CREATE\s+TABLE\s+"TreasuryTransfer"/i.test(migrationSqlRaw), 'M1.13 · migration CREATE TABLE TreasuryTransfer');
// ONgĐELETE Restrict cho fromAccount/toAccount FK (bảo vệ lịch sử)
assert(/TreasuryTransfer_fromAccountId_fkey[\s\S]*?ON\s+DELETE\s+RESTRICT/i.test(migrationSqlRaw), 'M1.14 · FK fromAccount ON DELETE RESTRICT');
assert(/TreasuryTransfer_toAccountId_fkey[\s\S]*?ON\s+DELETE\s+RESTRICT/i.test(migrationSqlRaw), 'M1.15 · FK toAccount ON DELETE RESTRICT');

// ─── M2: compute-fx-diff.mjs HÀNH VI · 4 case (D42) ────────────────────
console.log('\n▪ M2 · compute-fx-diff HÀNH VI · 4 case');

// M2.a: đủ transfer + rate ⇒ number.
{
  // VND → USDT · 25000000 VND ra, 1000 USDT vào, rate lịch sử ẩn = amountOut/amountIn = 25000
  //   rateNow(USDT) = 25200 ⇒ gain = 1000 × (25200 - 25000) = +200000 VNĐ
  const r = computeFxDiff({
    transfers: [
      { fromCurrency: 'VND', toCurrency: 'USDT', amountOut: 25_000_000, amountIn: 1000, rate: null },
    ],
    rateNowPerUnit: (c) => c === 'VND' ? 1 : c === 'USDT' ? 25_200 : null,
  });
  assert(r.gCanCompute === true, 'M2.a · gCanCompute=true khi đủ data');
  assert(r.gFxDiffVnd === 200_000, `M2.a · gFxDiffVnd = 200000 (đo ${r.gFxDiffVnd})`);
  assert(r.perHop.length === 1 && r.perHop[0].reason === 'ok', 'M2.a · perHop reason=ok');
}

// M2.b: thiếu rateNow currency ⇒ null + gCanCompute=false + missingRateCurrencies chứa USDT.
{
  const r = computeFxDiff({
    transfers: [
      { fromCurrency: 'VND', toCurrency: 'USDT', amountOut: 25_000_000, amountIn: 1000, rate: null },
    ],
    rateNowPerUnit: (c) => c === 'VND' ? 1 : null,   // thiếu USDT
  });
  assert(r.gCanCompute === false, 'M2.b · gCanCompute=false khi thiếu rate');
  assert(r.gFxDiffVnd === null, `M2.b · gFxDiffVnd=null (đo ${r.gFxDiffVnd})`);
  assert(r.missingRateCurrencies.includes('USDT'), `M2.b · missingRateCurrencies chứa USDT (đo [${r.missingRateCurrencies.join(', ')}])`);
}

// M2.c: rate=null nhưng cùng currency ⇒ 0 contribVnd (same-currency).
{
  const r = computeFxDiff({
    transfers: [
      { fromCurrency: 'USDT', toCurrency: 'USDT', amountOut: 100, amountIn: 100, rate: null },
    ],
    rateNowPerUnit: (c) => c === 'VND' ? 1 : c === 'USDT' ? 25_200 : null,
  });
  assert(r.gCanCompute === true, 'M2.c · same-currency gCanCompute=true');
  assert(r.gFxDiffVnd === 0, `M2.c · gFxDiffVnd=0 (same-currency đo ${r.gFxDiffVnd})`);
  assert(r.perHop[0].reason === 'same-currency', 'M2.c · perHop reason=same-currency');
}

// M2.d: mutation — đổi rateNow(USDT) tăng ⇒ gFxDiffVnd TĂNG theo (hướng dương).
{
  const baseInput = {
    transfers: [
      { fromCurrency: 'VND', toCurrency: 'USDT', amountOut: 25_000_000, amountIn: 1000, rate: null },
    ],
  };
  const rBase = computeFxDiff({ ...baseInput, rateNowPerUnit: (c) => c === 'VND' ? 1 : c === 'USDT' ? 25_200 : null });
  const rHigher = computeFxDiff({ ...baseInput, rateNowPerUnit: (c) => c === 'VND' ? 1 : c === 'USDT' ? 25_500 : null });
  assert(rHigher.gFxDiffVnd > rBase.gFxDiffVnd, `M2.d · rateNow(USDT) TĂNG ⇒ g TĂNG (base ${rBase.gFxDiffVnd} · higher ${rHigher.gFxDiffVnd})`);
  const rLower = computeFxDiff({ ...baseInput, rateNowPerUnit: (c) => c === 'VND' ? 1 : c === 'USDT' ? 24_800 : null });
  assert(rLower.gFxDiffVnd < 0, `M2.d · rateNow GIẢM dưới rateAtTransfer ⇒ g ÂM (đo ${rLower.gFxDiffVnd})`);
}

// Cash-out to VND: KHÔNG contribute (float đã ra).
{
  const r = computeFxDiff({
    transfers: [{ fromCurrency: 'USDT', toCurrency: 'VND', amountOut: 100, amountIn: 2_500_000, rate: 25_000 }],
    rateNowPerUnit: (c) => c === 'VND' ? 1 : c === 'USDT' ? 25_200 : null,
  });
  assert(r.perHop[0].reason === 'cash-out to VND', 'M2.e · cash-out to VND ⇒ reason chuẩn');
  assert(r.gFxDiffVnd === 0, `M2.e · cash-out KHÔNG contribute (đo ${r.gFxDiffVnd})`);
}

// ─── M3: custody-reconciliation wire ─────────────────────────────────────
console.log('\n▪ M3 · custody-reconciliation wire (page.tsx dùng computeFxDiff)');

assert(/import\s*\{\s*computeFxDiff\s*\}\s*from\s*['"]@\/lib\/treasury\/compute-fx-diff\.mjs['"]/.test(reconPageSrc),
  'M3.1 · page.tsx IMPORT computeFxDiff (E20 · phải có tham chiếu thật, không 0-delta)');
assert(/computeFxDiff\s*\(/.test(reconPageSrc), 'M3.2 · page.tsx GỌI computeFxDiff thật');
// K9a bất biến: hSwallowsG cờ ở hàm thuần vẫn hoạt động khi g=null.
{
  const rNull = computeReconciliation({
    outflowVnd: 400, aUsdtWalletVnd: 10, bAgencyVnd: 20, cVccProviderVnd: 30, dGadsBalanceVnd: 40,
    eTotalPayVnd: 50, fFeeVnd: 60, gFxDiffVnd: null,
  });
  assert(rNull.hSwallowsG === true, 'M3.3 · gFxDiffVnd=null ⇒ hSwallowsG=true (K9a bất biến giữ)');
  const rNum = computeReconciliation({
    outflowVnd: 400, aUsdtWalletVnd: 10, bAgencyVnd: 20, cVccProviderVnd: 30, dGadsBalanceVnd: 40,
    eTotalPayVnd: 50, fFeeVnd: 60, gFxDiffVnd: 5,
  });
  assert(rNum.hSwallowsG === false, 'M3.4 · gFxDiffVnd=số ⇒ hSwallowsG=false');
}

// ─── M4: API /api/treasury/accounts gate ─────────────────────────────────
console.log('\n▪ M4 · API /api/treasury/accounts gate + shape');

assert(/checkApiRole\(['"]LEADER['"]\)/.test(accountsRouteSrc), 'M4.1 · GET /accounts gate LEADER');
assert(/checkApiRole\(['"]FOUNDER['"]\)/.test(accountsRouteSrc), 'M4.2 · POST /accounts gate FOUNDER');
assert(/checkApiRole\(['"]FOUNDER['"]\)/.test(accountsIdRouteSrc), 'M4.3 · PATCH/DELETE /accounts/[id] gate FOUNDER');
// D99·D100c · soft delete khi có transfer ref
assert(/treasuryTransfer\.count/.test(accountsIdRouteSrc), 'M4.4 · DELETE kiểm transfer.count (D99·D100c)');
assert(/softDeleted/.test(accountsIdRouteSrc), 'M4.5 · DELETE trả softDeleted flag');
// P2002 handling (@@unique)
assert(/P2002/.test(accountsRouteSrc), 'M4.6 · POST xử lý P2002 duplicate (@@unique)');

// ─── M5: API /api/treasury/transfers gate + kiểm ràng buộc ──────────────
console.log('\n▪ M5 · API /api/treasury/transfers gate + ràng buộc');

assert(/checkApiRole\(['"]LEADER['"]\)/.test(transfersRouteSrc), 'M5.1 · GET /transfers gate LEADER');
assert(/checkApiRole\(['"]FOUNDER['"]\)/.test(transfersRouteSrc), 'M5.2 · POST /transfers gate FOUNDER');
assert(/checkApiRole\(['"]FOUNDER['"]\)/.test(transfersIdRouteSrc), 'M5.3 · PATCH/DELETE /transfers/[id] gate FOUNDER');
// Kiểm 2 account cùng workspace (chống chéo tenant)
assert(/treasuryAccount\.findMany/.test(transfersRouteSrc), 'M5.4 · POST verify 2 account cùng workspace');
// rate ↔ currency ràng buộc
assert(/rate\s+required\s+when\s+currencyOut\s*!=\s*currencyIn/.test(transfersRouteSrc), 'M5.5 · POST rate BẮT BUỘC khi currency khác');
assert(/rate\s+must\s+be\s+omitted\s+when\s+currencyOut\s*==\s*currencyIn/.test(transfersRouteSrc), 'M5.6 · POST CẤM rate khi same-currency');
// from != to
assert(/fromAccountId\s+and\s+toAccountId\s+must\s+differ/.test(transfersRouteSrc), 'M5.7 · POST from != to');
// PATCH cũng ràng rate ↔ currency (post-merge)
assert(/rate\s+required\s+when\s+currencyOut\s*!=\s*currencyIn/.test(transfersIdRouteSrc), 'M5.8 · PATCH rate ↔ currency ràng buộc');

// ─── M6: UI ReconciliationWorkspace + 2 ledger ──────────────────────────
console.log('\n▪ M6 · UI hiện (g) số + 2 ledger tab');

// V5 · nhãn (g) đổi khi có số
assert(/rec\.g\s*!=\s*null/.test(reconWorkspaceSrc), 'M6.1 · UI branch rec.g != null (hiện chi tiết khi có số)');
assert(/TreasuryTransfer\s+chain/.test(reconWorkspaceSrc), 'M6.2 · UI ghi rõ nguồn = TreasuryTransfer chain');
// V6 · 2 ledger import + render
assert(/import\s+TreasuryAccountLedger/.test(reconWorkspaceSrc), 'M6.3 · UI import TreasuryAccountLedger');
assert(/import\s+TreasuryTransferLedger/.test(reconWorkspaceSrc), 'M6.4 · UI import TreasuryTransferLedger');
assert(/<TreasuryAccountLedger/.test(reconWorkspaceSrc), 'M6.5 · UI render TreasuryAccountLedger');
assert(/<TreasuryTransferLedger/.test(reconWorkspaceSrc), 'M6.6 · UI render TreasuryTransferLedger');
// Nhãn hSwallowsG cũ vẫn còn (khi g=null · K9a memory: xoá cờ = im lặng biến chi phí thành thất thoát)
assert(/hSwallowsG/.test(reconWorkspaceSrc), 'M6.7 · giữ cờ hSwallowsG (K9a landmine · CẤM xoá)');

// ─── M7: CẤM prompt/confirm + CẤM import chéo _components/ + hằng tỷ giá ──
console.log('\n▪ M7 · CẤM prompt/confirm + CẤM import chéo _components + hằng tỷ giá treasury/**');

// D92b · CẤM prompt/confirm native trong 2 ledger mới
for (const [name, src] of [['TreasuryAccountLedger', accountLedgerSrc], ['TreasuryTransferLedger', transferLedgerSrc]]) {
  assert(!/\bwindow\s*\.\s*prompt\s*\(/.test(src) && !/\bwindow\s*\.\s*confirm\s*\(/.test(src) && !/(^|[^.\w])prompt\s*\(/.test(src) && !/(^|[^.\w])confirm\s*\(/.test(src),
    `M7.1 · ${name} · KHÔNG prompt/confirm native (D92b)`);
}
// K9a landmine 4 · CẤM import chéo `_components/` của route KHÁC
for (const [name, src] of [['TreasuryAccountLedger', accountLedgerSrc], ['TreasuryTransferLedger', transferLedgerSrc]]) {
  const crossImports = src.match(/from\s+['"](?:@\/app\/[^'"]*\/_components\/|\.\.\/[^'"]*\/_components\/)[^'"]+['"]/g) ?? [];
  assert(crossImports.length === 0,
    `M7.2 · ${name} · 0 import chéo _components/ route khác (K9a landmine 4; đo ${crossImports.length})`);
}
// K9a landmine 2 · CẤM hằng tỷ giá 5+ chữ số trong file mới treasury/** (guard cũ K9a chỉ quét reconciliation/**).
// Whitelist: MAX/limit/timeout/pixel constants — chỉ khớp số 5+ digit dạng 20_000+ nghi ngờ.
{
  const fxRateRe = /\b\d{2}[_,]?\d{3}(?![_,]?\d{3})\b/g;
  const found = fxDiffSrc.match(fxRateRe) ?? [];
  assert(found.length === 0, `M7.3 · compute-fx-diff.mjs · 0 hằng 5-chữ-số (nghi ngờ tỷ giá cứng) — đo [${found.join(', ')}]`);
}
// Sidecar .d.mts tồn tại (luật 8e)
assert(existsSync(FX_DIFF_DMTS), 'M7.4 · compute-fx-diff.d.mts sidecar (luật 8e)');
assert(!existsSync(join(SRC, 'lib', 'treasury', 'compute-fx-diff.ts')), 'M7.5 · KHÔNG có compute-fx-diff.ts cùng dir (luật 8e collision)');

// ─── Tổng ───────────────────────────────────────────────────────────────
console.log(`\n▶ Kết quả: ${pass} pass · ${fail} fail\n`);
if (fail > 0) process.exit(1);
