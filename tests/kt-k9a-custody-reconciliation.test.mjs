// K9a · ĐỐI SOÁT KÝ QUỸ · SOURCE-TRUTH + BEHAVIORAL GUARD (D32 · §K.2)
//
// 7 NHÓM (V6 §K9a):
//   (a) HÀNH VI · 8 số hạng CỘNG ĐỦ (import hàm thuần) — mặt DƯƠNG E17:
//                đủ (a)-(f) + outflow ⇒ (h) ra số; thiếu 1 vế ⇒ h=null +
//                missing chứa tên vế thiếu.
//   (b) ÂM · Total Bonus CẤM vào phương trình — 0 tham chiếu bonus/totalBonus/
//                netCost/paymentsTotal trong custody-reconciliation.mjs +
//                reconciliation/page.tsx + ReconciliationWorkspace + CustodyLedger
//                trên đường tính 8 vế (D31b · findings §K.2 dòng 515).
//   (c) ÂM · Float KHÔNG phải chi phí — hàm thuần TÁCH (a)-(d) làm nhóm riêng,
//                page.tsx không cộng aVnd/bVnd/cVnd/dVnd vào bất kỳ biểu thức
//                tổng "cost"/"expense"/"pnl" nào (findings §K.2 luật đọc).
//   (d) DƯƠNG · DÙNG LẠI 5 helper — assert `computeReconciliation` +
//                `sumCustodyByKind` + `sumFeeVnd` + `pickLatestPerCustody` +
//                `adsCostForPeriod` + `pickLatestBefore` + `rateOfMonth` +
//                `topupSourceToVnd` + `ratesByMonth` + `pickRateWithFallback`
//                + `WaterfallBlock` được IMPORT + GỌI THẬT (E20: 0 delta không
//                chứng minh có dùng — phải assert có tham chiếu).
//   (e) ÂM · Thiếu dữ liệu ⇒ đếm+báo, không bịa — 0 `?? 0`/`|| 0` trên kết quả
//                quy đổi trong custody-reconciliation.mjs + page.tsx + ledger,
//                trừ chỗ HỢP LỆ (a-f numeric fallback trong render UI · 0=chưa
//                nhập); (g) không tính được ⇒ nhãn "chưa đo được", cờ
//                `hSwallowsG=true` khi g=null (D142c · D127b).
//   (f) DƯƠNG · Per-workspace — mọi truy vấn Prisma trong page.tsx mang
//                workspaceId (ws !== undefined); API custody dùng writeWorkspaceId;
//                ÂM 0 truy vấn cố ý bỏ workspaceId (RULE-2 · M4 findings).
//   (g) DI DỜI ĐƯỢC (§0.1e · D133b) — lib custody-reconciliation.mjs 0 chuỗi
//                `/…` (0 biết đường dẫn); nhãn UI khối này KHÔNG gõ chuỗi slug
//                (page + workspace + ledger).
//
// Đột biến (dán RAW đầy đủ trong ship report): ≥6 cặp 2 chiều · mỗi nhóm ĐỎ
// ít nhất một lần (E13). Backup ĐÍCH ở scratchpad NGOÀI lucky-crm/ (§0.2 luật 8).
//
// Assertion nhãn "TRƯỚC/thứ tự" ⇒ neo SO VỊ TRÍ + \b (bài học α-FIX-2 + FIX-2).

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeReconciliation,
  sumCustodyByKind,
  sumFeeVnd,
  pickLatestPerCustody,
} from '../src/lib/treasury/custody-reconciliation.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

const CUSTODY_MJS = join(SRC, 'lib', 'treasury', 'custody-reconciliation.mjs');
const CUSTODY_DMTS = join(SRC, 'lib', 'treasury', 'custody-reconciliation.d.mts');
const TREASURY_INDEX = join(SRC, 'lib', 'treasury', 'index.ts');
const RBAC_GATE = join(SRC, 'lib', 'rbac-gate.ts');
const RECON_PAGE = join(SRC, 'app', '(dash)', 'treasury', 'reconciliation', 'page.tsx');
const RECON_WORKSPACE = join(SRC, 'app', '(dash)', 'treasury', 'reconciliation', 'ReconciliationWorkspace.tsx');
const RECON_DIR = join(SRC, 'app', '(dash)', 'treasury', 'reconciliation');
const CUSTODY_LEDGER = join(SRC, 'app', '(dash)', 'treasury', 'reconciliation', '_client', 'CustodyLedger.tsx');
const CUSTODY_API_ROUTE = join(SRC, 'app', 'api', 'treasury', 'custody', 'route.ts');
const CUSTODY_API_ID = join(SRC, 'app', 'api', 'treasury', 'custody', '[id]', 'route.ts');
const WATERFALL = join(SRC, 'app', '(dash)', 'analytics-hub', 'net-profit', '_components', 'WaterfallChart.tsx');
const WATERFALL_BLOCK = join(SRC, 'components', 'charts', 'WaterfallBlock.tsx');
const FUND_WORKSPACE = join(SRC, 'app', '(dash)', 'treasury', 'fund', 'FundWorkspace.tsx');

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

console.log('\n▶ kt/K9a · ĐỐI SOÁT KÝ QUỸ · 8 số hạng · source-truth + behavioral guard');

const custodyMjsRaw = readFileSync(CUSTODY_MJS, 'utf8');
const custodyMjsSrc = stripComments(custodyMjsRaw);
const custodyDmts = readFileSync(CUSTODY_DMTS, 'utf8');
const treasuryIndexSrc = stripComments(readFileSync(TREASURY_INDEX, 'utf8'));
const rbacGateSrc = stripComments(readFileSync(RBAC_GATE, 'utf8'));
const reconPageRaw = readFileSync(RECON_PAGE, 'utf8');
const reconPageSrc = stripComments(reconPageRaw);
const reconWorkspaceRaw = readFileSync(RECON_WORKSPACE, 'utf8');
const reconWorkspaceSrc = stripComments(reconWorkspaceRaw);
const ledgerSrc = stripComments(readFileSync(CUSTODY_LEDGER, 'utf8'));
const custodyApiSrc = stripComments(readFileSync(CUSTODY_API_ROUTE, 'utf8'));
const custodyApiIdSrc = stripComments(readFileSync(CUSTODY_API_ID, 'utf8'));
const waterfallSrc = stripComments(readFileSync(WATERFALL, 'utf8'));
const waterfallBlockRaw = readFileSync(WATERFALL_BLOCK, 'utf8');
const waterfallBlockSrc = stripComments(waterfallBlockRaw);
const fundWorkspaceSrc = stripComments(readFileSync(FUND_WORKSPACE, 'utf8'));

// ─── (a) HÀNH VI · computeReconciliation 8 số hạng CỘNG ĐỦ ───────────────
console.log('\n▪ (a) HÀNH VI · computeReconciliation + sumCustodyByKind + sumFeeVnd + pickLatestPerCustody (E17 mặt DƯƠNG)');

// Ca a.1: đủ (a)-(f) · g=null (K9a chưa đo) ⇒ h ra số + hSwallowsG=true.
{
  const r = computeReconciliation({
    outflowVnd: 400_000_000,
    aUsdtWalletVnd: 15_000_000,
    bAgencyVnd: 25_000_000,
    cVccProviderVnd: 18_000_000,
    dGadsBalanceVnd: 9_500_000,
    eTotalPayVnd: 322_000_000,
    fFeeVnd: 8_400_000,
    gFxDiffVnd: null,   // K9a chưa có nguồn
  });
  const expectedH = 400_000_000 - (15_000_000 + 25_000_000 + 18_000_000 + 9_500_000 + 322_000_000 + 8_400_000);
  assert(r.h === expectedH, `(a.1) đủ 6 vế + outflow · g=null ⇒ h = ${expectedH} (đo ${r.h})`);
  assert(r.hSwallowsG === true, '(a.1) g=null ⇒ hSwallowsG=true (nhãn UI phải nói "(h) đang chứa (g)")');
  assert(r.missing.length === 0, `(a.1) missing rỗng (đo ${r.missing.length})`);
}

// Ca a.2: đủ hết 7 vế (g=có số) ⇒ h ra số + hSwallowsG=false.
{
  const r = computeReconciliation({
    outflowVnd: 400_000_000,
    aUsdtWalletVnd: 15_000_000,
    bAgencyVnd: 25_000_000,
    cVccProviderVnd: 18_000_000,
    dGadsBalanceVnd: 9_500_000,
    eTotalPayVnd: 322_000_000,
    fFeeVnd: 8_400_000,
    gFxDiffVnd: 2_100_000,
  });
  const expectedH = 400_000_000 - (15_000_000 + 25_000_000 + 18_000_000 + 9_500_000 + 322_000_000 + 8_400_000 + 2_100_000);
  assert(r.h === expectedH, `(a.2) đủ 7 vế ⇒ h = ${expectedH} (đo ${r.h})`);
  assert(r.hSwallowsG === false, '(a.2) g=có số ⇒ hSwallowsG=false');
}

// Ca a.3: THIẾU (b) ⇒ h=null + missing chứa "(b)".
{
  const r = computeReconciliation({
    outflowVnd: 400_000_000,
    aUsdtWalletVnd: 15_000_000,
    bAgencyVnd: null,   // thiếu
    cVccProviderVnd: 18_000_000,
    dGadsBalanceVnd: 9_500_000,
    eTotalPayVnd: 322_000_000,
    fFeeVnd: 8_400_000,
    gFxDiffVnd: null,
  });
  assert(r.h === null, `(a.3) thiếu (b) ⇒ h=null (đo ${r.h})`);
  assert(r.missing.some((m) => m.includes('(b)')), `(a.3) missing chứa "(b)" (đo ${r.missing.join(', ')})`);
}

// Ca a.4: thiếu outflowVnd ⇒ h=null + missing chứa "Quỹ ra"/"đợt nạp".
{
  const r = computeReconciliation({
    outflowVnd: null,
    aUsdtWalletVnd: 0,
    bAgencyVnd: 0,
    cVccProviderVnd: 0,
    dGadsBalanceVnd: 0,
    eTotalPayVnd: 0,
    fFeeVnd: 0,
    gFxDiffVnd: null,
  });
  assert(r.h === null, `(a.4) outflow=null ⇒ h=null (đo ${r.h})`);
  assert(r.missing.some((m) => /Quỹ ra|đợt nạp/.test(m)), `(a.4) missing chứa "Quỹ ra" (đo ${r.missing.join(', ')})`);
}

// Ca a.5: sumCustodyByKind — có dòng NHƯNG mọi dòng không quy được ⇒ vế null.
{
  const snapshots = [
    { custodyKind: 'USDT_WALLET', amount: 1000, currencyCode: 'EUR' },   // rate EUR chưa có
    { custodyKind: 'AGENCY',      amount: 500,  currencyCode: 'USD' },
  ];
  const quote = (a, code) => code === 'USD' ? a * 25000 : null;
  const r = sumCustodyByKind(snapshots, quote);
  assert(r.totalByKindVnd['USDT_WALLET'] === null, `(a.5) USDT allMissing ⇒ null (đo ${r.totalByKindVnd['USDT_WALLET']})`);
  assert(r.totalByKindVnd['AGENCY'] === 500 * 25000, `(a.5) AGENCY quy được ⇒ ${500 * 25000} (đo ${r.totalByKindVnd['AGENCY']})`);
  assert(r.byKind['USDT_WALLET'].missingCount === 1, `(a.5) USDT missingCount=1 (đo ${r.byKind['USDT_WALLET'].missingCount})`);
}

// Ca a.6: sumFeeVnd — Σ (source − dest) × rate; bỏ qua dòng thiếu vế.
{
  const topups = [
    { amount: 1000, amountSource: 1010, rateVndPerUnit: 25000 },   // phí = 10 × 25000 = 250,000
    { amount: 500,  amountSource: 505,  rateVndPerUnit: 25000 },   // phí = 5 × 25000 = 125,000
    { amount: 100,  amountSource: null, rateVndPerUnit: 25000 },   // thiếu ⇒ skip
    { amount: 100,  amountSource: 100,  rateVndPerUnit: null },    // thiếu rate ⇒ skip
  ];
  const r = sumFeeVnd(topups);
  assert(r.feeVnd === 250_000 + 125_000, `(a.6) fee = 375,000 (đo ${r.feeVnd})`);
  assert(r.skippedCount === 2 && r.countedCount === 2, `(a.6) skipped=2 counted=2 (đo skip=${r.skippedCount} count=${r.countedCount})`);
}

// Ca a.7: pickLatestPerCustody — lấy mới nhất per (kind × name × currency) ≤ maxPeriod.
{
  const snaps = [
    { custodyKind: 'AGENCY', custodyName: 'FastFwd', currencyId: 1, currencyCode: 'USD', amount: 1000, periodKey: '2026-06' },
    { custodyKind: 'AGENCY', custodyName: 'FastFwd', currencyId: 1, currencyCode: 'USD', amount: 1500, periodKey: '2026-07' },
    { custodyKind: 'AGENCY', custodyName: 'FastFwd', currencyId: 1, currencyCode: 'USD', amount: 2000, periodKey: '2026-08' },   // ngoài kỳ
    { custodyKind: 'AGENCY', custodyName: 'Other',   currencyId: 1, currencyCode: 'USD', amount: 300,  periodKey: '2026-07' },
  ];
  const r = pickLatestPerCustody(snaps, '2026-07');
  assert(r.length === 2, `(a.7) 2 pairs (đo ${r.length})`);
  const fastFwd = r.find((x) => x.custodyName === 'FastFwd');
  assert(fastFwd?.amount === 1500 && fastFwd?.periodKey === '2026-07', `(a.7) FastFwd pick 2026-07 = 1500 (đo ${fastFwd?.amount} @ ${fastFwd?.periodKey})`);
}

// ─── (b) ÂM · Total Bonus CẤM vào phương trình (D31b · findings §K.2:515) ─
console.log('\n▪ (b) ÂM · 0 tham chiếu Bonus/netCost trong đường tính 8 vế');

const BONUS_TOKENS = /\b(?:bonus|totalBonus|thresholdAdvantage)\w*/i;
const NETCOST_TOKENS = /\b(?:netCost|totalAds)\w*/i;
assert(!BONUS_TOKENS.test(custodyMjsSrc), '(b) custody-reconciliation.mjs: 0 token bonus');
assert(!NETCOST_TOKENS.test(custodyMjsSrc), '(b) custody-reconciliation.mjs: 0 token netCost/totalAds');
assert(!BONUS_TOKENS.test(reconPageSrc), '(b) reconciliation/page.tsx: 0 token bonus');
assert(!NETCOST_TOKENS.test(reconPageSrc), '(b) reconciliation/page.tsx: 0 token netCost/totalAds');
assert(!BONUS_TOKENS.test(reconWorkspaceSrc), '(b) ReconciliationWorkspace: 0 token bonus');
assert(!BONUS_TOKENS.test(ledgerSrc), '(b) CustodyLedger: 0 token bonus');

// paymentsTotal (native) không được đọc trực tiếp — orchestrator phải qua
// paymentsUsdInMonth (ads-cost-period.mjs · hiệu luỹ kế · E20). page.tsx CHỈ
// đọc `adsCost.period.totalVnd` — không đọc `paymentsTotal` thô.
assert(!/\bpaymentsTotal(?!Usd)\b/.test(reconPageSrc),
  '(b) reconciliation/page.tsx: 0 tham chiếu native paymentsTotal (đọc qua adsCostForPeriod · E20 · ①)');

// ─── (c) ÂM · Float (a)-(d) KHÔNG phải chi phí (findings §K.2 luật đọc) ──
console.log('\n▪ (c) ÂM · float không cộng vào tổng cost/expense/pnl nào');

// Trong hàm thuần: (a)(b)(c)(d) được TRỪ khỏi outflow, không CỘNG vào tổng "cost".
// Kiểm: không có biểu thức `pnl`/`cost`/`expense` trong custody-reconciliation.mjs.
const COST_TOKENS = /\b(?:cost|expense|pnl|profit|loss|adscost|chiphi)\w*/i;
assert(!COST_TOKENS.test(custodyMjsSrc), '(c) custody-reconciliation.mjs: 0 token cost/expense/pnl (float ≠ chi phí)');

// Trong ReconciliationWorkspace nhãn cho (a)(b)(c)(d) phải chứa "float"/"tồn"/
// "còn đó"/"chưa tiêu" (DƯƠNG · nhãn nói đúng bản chất float).
assert(/tiền còn đó, chưa tiêu|float|tồn/i.test(reconWorkspaceSrc),
  '(c) ReconciliationWorkspace: có nhãn "float"/"tiền còn đó, chưa tiêu" (DƯƠNG · findings §K.2)');

// FundWorkspace lối vào K9a: không cộng aVnd/bVnd/cVnd vào bất kỳ pnl/expense
// biến nào — chỉ chèn link. Kiểm: 0 chỗ khai biến aVnd/bVnd/cVnd trong FundWorkspace.
assert(!/\b(?:aVnd|bVnd|cVnd|dGadsBalanceVnd)\b/.test(fundWorkspaceSrc),
  '(c) FundWorkspace KHÔNG import float per-kind (không lẫn vào widget P&L)');

// ─── (d) DƯƠNG · dùng lại 5 helper (E20: có tham chiếu THẬT, không 0 delta) ─
console.log('\n▪ (d) DƯƠNG · IMPORT + gọi thật 5 helper');

// (d.1) computeReconciliation được gọi trong page.tsx.
assert(/\bcomputeReconciliation\s*\(\s*\{/.test(reconPageSrc),
  '(d.1) page.tsx GỌI computeReconciliation({...})');

// (d.2) topupSourceToVnd được gọi trong page.tsx.
assert(/\btopupSourceToVnd\s*\(/.test(reconPageSrc),
  '(d.2) page.tsx GỌI topupSourceToVnd(...) (RULE-3: dùng lại hàm K3a-v2)');

// (d.3) adsCostForPeriod được gọi trong page.tsx.
assert(/\badsCostForPeriod\s*\(/.test(reconPageSrc),
  '(d.3) page.tsx GỌI adsCostForPeriod(...) (RULE-3: nuôi vế (e))');

// (d.4) pickLatestBefore được import + gọi trong page.tsx (vế (d) balance GAds).
assert(/import\s*\{[^}]*\bpickLatestBefore\b[^}]*\}\s*from\s*['"][^'"]*pick-prev\.mjs['"]/.test(reconPageRaw),
  '(d.4) page.tsx IMPORT pickLatestBefore từ analytics/pick-prev.mjs');
assert(/\bpickLatestBefore\s*\(/.test(reconPageSrc),
  '(d.4) page.tsx GỌI pickLatestBefore(...) (RULE-3: dùng lại K10 helper)');

// (d.5) rateOfMonth được gọi trong page.tsx (vế (d)).
assert(/\brateOfMonth\s*\(/.test(reconPageSrc),
  '(d.5) page.tsx GỌI rateOfMonth(...) (D30a giá vốn · CẤM Wise-frozen)');

// (d.6) ratesByMonth + pickRateWithFallback (rate-math.mjs) — quy custody non-VND.
assert(/import\s*\{[^}]*\bratesByMonth\b[^}]*\}\s*from\s*['"][^'"]*rate-math\.mjs['"]/.test(reconPageRaw),
  '(d.6) page.tsx IMPORT ratesByMonth từ rate-math.mjs');
assert(/\bpickRateWithFallback\s*\(/.test(reconPageSrc),
  '(d.6) page.tsx GỌI pickRateWithFallback(...) (fallback tháng liền trước)');

// (d.7) FIX-1 · WaterfallBlock đã dời sang shared components. Cả reconciliation
// lẫn WaterfallChart (Net Profit) đều import từ `@/components/charts/WaterfallBlock`
// — không route nào import chéo `_components/` của route khác (§0.1e vế 3).
const IMPORT_SHARED_WATERFALL_RE = /import\s*\{[^}]*\bWaterfallBlock\b[^}]*\}\s*from\s*['"]@\/components\/charts\/WaterfallBlock['"]/;
assert(IMPORT_SHARED_WATERFALL_RE.test(reconWorkspaceRaw),
  '(d.7) ReconciliationWorkspace IMPORT WaterfallBlock từ @/components/charts/WaterfallBlock (shared)');
assert(IMPORT_SHARED_WATERFALL_RE.test(waterfallSrc),
  '(d.7) WaterfallChart (Net Profit) IMPORT WaterfallBlock từ shared (RULE-3: tái dùng đúng chỗ)');
assert(/<WaterfallBlock\b/.test(reconWorkspaceSrc),
  '(d.7) ReconciliationWorkspace RENDER <WaterfallBlock/> ít nhất 1 lần');

// (d.8) WaterfallBlock định nghĩa DUY NHẤT tại shared components (0 bản chép).
assert(/^export function WaterfallBlock\b/m.test(waterfallBlockSrc),
  '(d.8) src/components/charts/WaterfallBlock.tsx EXPORT function WaterfallBlock');

// (d.9) ĐỘ PHỦ · custom-reconciliation.mjs định nghĩa ĐÚNG 1 chỗ (0 bản chép).
function walkTsx(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walkTsx(p, acc);
    else if (/\.(tsx?|mjs)$/.test(name)) acc.push(p);
  }
  return acc;
}
const allTs = walkTsx(SRC);
const computeReconDefs = allTs.filter((p) => {
  const s = stripComments(readFileSync(p, 'utf8'));
  return /export\s+function\s+computeReconciliation\b/.test(s);
});
assert(computeReconDefs.length === 1 && computeReconDefs[0] === CUSTODY_MJS,
  `(d.9) computeReconciliation định nghĩa ĐÚNG 1 chỗ ở custody-reconciliation.mjs (đo ${computeReconDefs.length})`);
const waterfallBlockDefs = allTs.filter((p) => {
  const s = stripComments(readFileSync(p, 'utf8'));
  return /export\s+function\s+WaterfallBlock\b/.test(s);
});
assert(waterfallBlockDefs.length === 1 && waterfallBlockDefs[0] === WATERFALL_BLOCK,
  `(d.9) WaterfallBlock định nghĩa ĐÚNG 1 chỗ ở src/components/charts/WaterfallBlock.tsx (đo ${waterfallBlockDefs.length}${waterfallBlockDefs.length ? ' · ' + waterfallBlockDefs.map((f) => f.replace(SRC, '')).join(' · ') : ''})`);

// ─── (e) ÂM · Thiếu dữ liệu ⇒ đếm+báo, không bịa (D142c · D127b) ─────────
console.log('\n▪ (e) ÂM · 0 `?? 0`/`|| 0` trên kết quả quy đổi · (g) không tính được ⇒ có nhãn');

// custody-reconciliation.mjs: hàm thuần CẤM `?? 0` / `|| 0` với biến null-able
// từ input. Ngoại lệ HỢP LỆ: `+ 0` trong `sumOrNull` (khởi tạo累), ` ?? 0`
// trong `sumCustodyByKind` với `acc[key] += (acc[key] ?? 0) + …` (record init).
// Cách chấm chặt: assert không có pattern `= <input>.<field> ?? 0` với vế trái
// là input tham số (outflowVnd/aUsdtWalletVnd/...).
const BAD_COALESCE_ON_INPUT = /\b(?:outflowVnd|aUsdtWalletVnd|bAgencyVnd|cVccProviderVnd|dGadsBalanceVnd|eTotalPayVnd|fFeeVnd|gFxDiffVnd)\s*\?\?\s*0/;
assert(!BAD_COALESCE_ON_INPUT.test(custodyMjsSrc),
  '(e) custody-reconciliation.mjs: 0 `<inputVnd> ?? 0` (D142c · CẤM null → 0)');

// page.tsx: 0 pattern `.someVnd ?? 0` khi tính vế của phương trình. Ngoại lệ:
// `rec.a ?? 0` trong ReconciliationWorkspace render Waterfall là HỢP LỆ (0=chưa
// nhập = valid E17 mặt dương; nhãn UI đã nói).
const BAD_PAGE_COALESCE = /(?:rateUsd|rateVndPerUnit|amountToVnd)\w*\s*\?\?\s*0/;
assert(!BAD_PAGE_COALESCE.test(reconPageSrc),
  '(e) reconciliation/page.tsx: 0 `<quyDoiKQ> ?? 0` (D142c)');

// (g) không tính được ⇒ hàm thuần trả g=null và cờ hSwallowsG=true; UI có nhãn
// "chưa đo được"/"(h) đang chứa (g)".
{
  const r = computeReconciliation({
    outflowVnd: 100, aUsdtWalletVnd: 10, bAgencyVnd: 10, cVccProviderVnd: 10,
    dGadsBalanceVnd: 10, eTotalPayVnd: 40, fFeeVnd: 5, gFxDiffVnd: null,
  });
  assert(r.g === null && r.hSwallowsG === true, '(e) g=null ⇒ hSwallowsG=true (không gộp lặng)');
}
assert(/chưa đo được|hSwallowsG/.test(reconWorkspaceSrc),
  '(e) ReconciliationWorkspace: có nhãn "chưa đo được" hoặc handle `hSwallowsG` (E17 · findings §K.2 luật đọc)');

// Missing counters phải được HIỂN THỊ trong warnings — 0 count muted.
assert(/warnings\.\w+MissingRate|warnings\.\w+Missing|adsMissingRateRowCount|adsUnclassifiedCidCount/.test(reconWorkspaceSrc),
  '(e) ReconciliationWorkspace: hiển thị bộ đếm cảnh báo (D127b · loại + đếm + báo)');

// ─── (f) DƯƠNG · per-workspace (RULE-2 · M4 findings) ────────────────────
console.log('\n▪ (f) DƯƠNG · mọi truy vấn có workspaceId · API dùng writeWorkspaceId');

// Mỗi lời gọi prisma.*.findMany trong page.tsx phải per-workspace, TRỪ ngoại
// lệ HỢP LỆ khai TƯỜNG MINH:
//   · prisma.currency.findMany — Currency là bảng CHIỀU THAM CHIẾU dùng chung
//     (D89 · schema:1683 comment "dùng chung mọi workspace") — 0 tiền, ngoại lệ RULE-2.
//   · prisma.billingSnapshot.findMany với `accountId: { in: accountIds }` —
//     scope INDIRECT qua GoogleAdsAccount (đã lọc workspaceId ở query trước).
// Cách đếm: TỔNG findMany vs (đã đề cập workspaceId) + (Currency whitelist) +
// (BillingSnapshot via accountId whitelist).
const findManyBlocks = [];
{
  const re = /prisma\.(\w+)\.findMany\s*\(\s*(\{[\s\S]*?\})\s*\)/g;
  let m;
  while ((m = re.exec(reconPageSrc)) !== null) {
    findManyBlocks.push({ model: m[1], body: m[2] });
  }
}
const totalFindMany = findManyBlocks.length;
let wsScoped = 0;
for (const b of findManyBlocks) {
  const hasWsDirect = /workspaceId/.test(b.body);
  const isCurrencyGlobal = b.model === 'currency';   // D89 · dùng chung
  const isBillingSnapshotViaAccount = b.model === 'billingSnapshot' && /accountId\s*:\s*\{\s*in\s*:\s*accountIds/.test(b.body);
  if (hasWsDirect || isCurrencyGlobal || isBillingSnapshotViaAccount) wsScoped += 1;
}
assert(totalFindMany > 0 && wsScoped === totalFindMany,
  `(f) page.tsx: ${totalFindMany} prisma.findMany · ${wsScoped} per-workspace hoặc whitelist (Currency global · BillingSnapshot via accountId · RULE-2 · M4 findings)`);

// API custody: POST dùng writeWorkspaceId (không hardcode ws=1); GET dùng
// scopeWorkspaceId (fail-safe -1).
assert(/writeWorkspaceId\s*\(\s*session\s*\)/.test(custodyApiSrc),
  '(f) /api/treasury/custody POST · writeWorkspaceId(session)');
assert(/scopeWorkspaceId\s*\(\s*session\s*\)/.test(custodyApiSrc),
  '(f) /api/treasury/custody GET · scopeWorkspaceId(session)');
assert(/writeWorkspaceId\s*\(\s*session\s*\)/.test(custodyApiIdSrc),
  '(f) /api/treasury/custody/[id] DELETE · writeWorkspaceId ownership check');

// requireCustodyWrite khai MỘT chỗ ở rbac-gate.ts (khuôn D92a).
const custodyGateDefs = allTs.filter((p) => {
  const s = stripComments(readFileSync(p, 'utf8'));
  return /export\s+async\s+function\s+requireCustodyWrite\b/.test(s);
});
assert(custodyGateDefs.length === 1 && custodyGateDefs[0] === RBAC_GATE,
  `(f) requireCustodyWrite khai ĐÚNG 1 chỗ ở rbac-gate.ts (đo ${custodyGateDefs.length})`);
assert(/FOUNDER/.test(rbacGateSrc.split('requireCustodyWrite')[0].split('CUSTODY_WRITE_MIN')[1] ?? '')
  || /const\s+CUSTODY_WRITE_MIN\s*:\s*Role\s*=\s*['"]FOUNDER['"]/.test(rbacGateSrc),
  '(f) CUSTODY_WRITE_MIN = FOUNDER (D40 · sàn quyền nhập số dư ký quỹ)');

// ─── (g) DI DỜI ĐƯỢC (§0.1e · D133b) ─────────────────────────────────────
console.log('\n▪ (g) DI DỜI ĐƯỢC · lib 0 chuỗi /slug · nhãn UI mới không gõ đường dẫn');

// custody-reconciliation.mjs: KHÔNG import từ src/app (0 biết đường dẫn).
assert(!/from\s*['"](?:\.\.\/)+app\/|from\s*['"]@\/app\//.test(custodyMjsRaw),
  '(g) custody-reconciliation.mjs: 0 import từ tầng route (lib CẤM biết slug)');
// Không chứa chuỗi `/treasury/`, `/expenses`, `/dashboard` trong lib.
assert(!/['"]\/(?:treasury|expenses|dashboard|analytics-hub)/.test(custodyMjsSrc),
  '(g) custody-reconciliation.mjs: 0 chuỗi `/…` slug (§0.1e vế 1)');

// Nhãn UI mới của K9a: bó (page.tsx, workspace, ledger). Chuỗi `/…` chỉ được
// xuất hiện trong href/action attributes, KHÔNG trong text nodes/tooltips
// đọc-được. Cách chấm: pattern `/…` xuất hiện chỉ trong href="..."/action="…"
// / fetch('/api/…') / import from './…' — không trong `>{"…"}</` text.
// Grep-safe check: KHÔNG có literal `/treasury/reconciliation` trong nội dung
// text-node ("...text..." xen JSX). Bằng chứng dùng workspace: chuỗi này chỉ
// xuất hiện trong href attribute của FundWorkspace (V5 lối vào).
const K9A_SLUG = /['"]\/treasury\/reconciliation['"]/g;
const slugOccurrencesWorkspace = (reconWorkspaceSrc.match(K9A_SLUG) ?? []).length;
assert(slugOccurrencesWorkspace === 0,
  `(g) ReconciliationWorkspace: 0 literal '/treasury/reconciliation' (nhãn không gõ slug · đo ${slugOccurrencesWorkspace})`);
const slugOccurrencesLedger = (ledgerSrc.match(K9A_SLUG) ?? []).length;
assert(slugOccurrencesLedger === 0,
  `(g) CustodyLedger: 0 literal '/treasury/reconciliation' (đo ${slugOccurrencesLedger})`);

// ─── (h) ÂM · FIX-1 · 0 hằng tỷ giá trong treasury/reconciliation/**  +
//              0 import chéo `_components/` của route khác (§0.1e vế 3) ─────
console.log('\n▪ (h) ÂM · 0 hằng tỷ giá · 0 import chéo _components (FIX-1 · D30a · §0.1e)');

// (h.1) 0 numeric literal ≥ 5 chữ số (có/không dấu _) trong TOÀN reconciliation/**.
// Rate USD/VND rơi vào khoảng 22.000–30.000; hằng số ở đây = tái phạm bệnh cũ
// (hằng 25.000 lệch giá vốn thật 12% — Jason MASTER 18/08). Dải rộng hơn để
// bắt cả 12.345, 99999 dù không phải rate — mọi số ≥ 5 chữ số ở TÍNH TIỀN đều
// đáng ngờ (VND/USDT phổ biến trong dải này).
// Ngoại lệ HỢP LỆ: hằng dấu tách nghìn trong fmt (`1_000_000_000`) — dài hơn 5
// chữ số, thường 10 chữ số. Regex phân biệt: chấp nhận số ≥ 10 chữ số (billion).
const RATE_LITERAL_RE = /\b\d{2}[_,]?\d{3}(?![_,]?\d{3})\b/g;   // 5-6 chữ số, KHÔNG lấy phần "M"/tỷ
const reconFiles = [RECON_PAGE, RECON_WORKSPACE, CUSTODY_LEDGER, CUSTODY_MJS];
for (const f of reconFiles) {
  const rel = f.replace(SRC, '').replace(/\\/g, '/');
  const src = stripComments(readFileSync(f, 'utf8'));
  const hits = src.match(RATE_LITERAL_RE) ?? [];
  // Chấp nhận: đúng danh sách ngoại lệ hợp lệ tường minh (nếu cần trong tương lai).
  // Hiện tại: 0 tolerance — bất cứ số 5-6 chữ số nào trong code = ĐỎ.
  assert(hits.length === 0,
    `(h.1) ${rel}: 0 hằng số 5-6 chữ số (rate USD/VND) — đo ${hits.length}${hits.length ? ' · sample: ' + hits.slice(0, 3).join(', ') : ''}`);
}

// (h.2) `H_ALERT_ROUGH_RATE` bị XOÁ (FIX-1 · dấu chỉ chỗ hằng cũ ngồi).
// Nếu ai đó khôi phục ⇒ ĐỎ.
assert(!/\bH_ALERT_ROUGH_RATE\b/.test(reconWorkspaceSrc),
  '(h.2) ReconciliationWorkspace: 0 identifier H_ALERT_ROUGH_RATE (FIX-1 · xoá hằng)');

// (h.3) Rate USD/VND cho ngưỡng lấy TỪ PROPS (usdVndRateAtEnd) — server-side
// rateOfMonth. Assert positive: workspace nhận usdVndRateAtEnd; page truyền vào.
assert(/\busdVndRateAtEnd\b/.test(reconWorkspaceSrc),
  '(h.3 · POSITIVE) ReconciliationWorkspace dùng props usdVndRateAtEnd (rate server-side, không hằng)');
assert(/\busdVndRateAtEnd\b/.test(reconPageSrc),
  '(h.3 · POSITIVE) page.tsx tính + truyền usdVndRateAtEnd cho workspace');

// (h.4) Nhãn "chưa đủ dữ liệu để so ngưỡng" khi rate=null — mặt DƯƠNG E17
// (không câm im lặng, không rơi về hằng).
assert(/chưa đủ dữ liệu để so ngưỡng|insufficient-rate/.test(reconWorkspaceSrc),
  '(h.4) ReconciliationWorkspace: có nhãn "chưa đủ dữ liệu để so ngưỡng" khi rate=null (E17 · D127b)');

// (h.5) 0 import chéo private `_components/` của route khác (§0.1e vế 3).
// Cụ thể: reconciliation không import từ `analytics-hub/**/_components/`, và
// ngược lại analytics-hub không import từ `treasury/**/_components/`.
const CROSS_COMPONENTS_IMPORT_RE = /from\s*['"](?:\.\.[\\/])+(?:analytics-hub|dashboard|expenses|treasury\/(?!reconciliation))[^'"]*\/_components\/[^'"]*['"]/;
const AT_CROSS_COMPONENTS_RE = /from\s*['"]@\/app\/[^'"]*\/_components\/[^'"]*['"]/;
for (const f of reconFiles) {
  const rel = f.replace(SRC, '').replace(/\\/g, '/');
  const raw = readFileSync(f, 'utf8');
  const hitRel = CROSS_COMPONENTS_IMPORT_RE.test(raw);
  const hitAt = AT_CROSS_COMPONENTS_RE.test(raw);
  assert(!hitRel && !hitAt,
    `(h.5) ${rel}: 0 import chéo _components/ của route khác (§0.1e vế 3 · FIX-1)`);
}

// ─── Kết quả ─────────────────────────────────────────────────────────────
console.log(`\n[K9a guard] PASS ${pass} · FAIL ${fail}`);
if (fail > 0) process.exit(1);
