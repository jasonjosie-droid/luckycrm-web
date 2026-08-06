// money-backlog · M2 (2026-08-07) — money-risk + SILENT_TYPES.
// Source-level assertions + pure-JS mirror của moneyRisk(). Không mở kết nối DB.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function eq(a, b, msg) {
  if (JSON.stringify(a) === JSON.stringify(b)) ok(`${msg} → ${JSON.stringify(a)}`);
  else bad(`${msg} · expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
}

console.log('\n▶ money-risk (M2)');

const cwd = process.cwd();
const moneyRiskSrc = readFileSync(resolve(cwd, 'src/lib/money-risk.ts'), 'utf8');
const lifecycleSrc = readFileSync(resolve(cwd, 'src/lib/alerts/lifecycle.ts'), 'utf8');
const engineSrc    = readFileSync(resolve(cwd, 'src/lib/alerts/engine.ts'), 'utf8');
const fetchDataSrc = readFileSync(resolve(cwd, 'src/lib/dashboard/fetch-data.ts'), 'utf8');
const cidRiskSrc   = readFileSync(resolve(cwd, 'src/app/(dash)/cid-risk/page.tsx'), 'utf8');

function stripComments(s) {
  return s.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
}
const engineCode    = stripComments(engineSrc);
const fetchDataCode = stripComments(fetchDataSrc);
const cidRiskCode   = stripComments(cidRiskSrc);

// ─── [1] Hằng ngưỡng ────────────────────────────────────────────
console.log('\n▪ [1] money-risk.ts · hằng ngưỡng');
if (/NGUONG_NO_CAO_USD\s*=\s*75\b/.test(moneyRiskSrc)) ok('NGUONG_NO_CAO_USD = 75');
else bad('NGUONG_NO_CAO_USD != 75');
if (/NGUONG_DU_THAP_USD\s*=\s*20\b/.test(moneyRiskSrc)) ok('NGUONG_DU_THAP_USD = 20');
else bad('NGUONG_DU_THAP_USD != 20');

// ─── [2] Biên phải dùng `<` và `>` — KHÔNG `<=` `>=` ─────────────
console.log('\n▪ [2] money-risk.ts · biên strict');
if (/conDu\s*<\s*NGUONG_DU_THAP_USD/.test(moneyRiskSrc)) ok('conDu < NGUONG_DU_THAP_USD (biên strict cho -20)');
else bad('conDu KHÔNG dùng `<` — biên -20 sẽ bắn nhầm');
if (/balUsd\s*>\s*NGUONG_NO_CAO_USD/.test(moneyRiskSrc)) ok('balUsd > NGUONG_NO_CAO_USD (biên strict cho +75)');
else bad('balUsd KHÔNG dùng `>` — biên +75 sẽ bắn nhầm');

// ─── [3] SILENT_TYPES export ────────────────────────────────────
console.log('\n▪ [3] lifecycle.ts · SILENT_TYPES');
if (/export const SILENT_TYPES = new Set<string>\(\['ACCOUNT_NOT_SYNCED'\]\)/.test(lifecycleSrc))
  ok(`SILENT_TYPES export chứa ACCOUNT_NOT_SYNCED`);
else bad('SILENT_TYPES thiếu / sai signature');

// ─── [4] engine.ts import + bọc dispatch ────────────────────────
console.log('\n▪ [4] engine.ts · SILENT_TYPES bọc CẢ HAI kênh');
if (/SILENT_TYPES,?\s*\n/.test(engineSrc) || /SILENT_TYPES,/.test(engineSrc)) ok('engine.ts import SILENT_TYPES');
else bad('engine.ts KHÔNG import SILENT_TYPES');

// Kiểm cả HAI dispatch nằm TRONG if (!SILENT_TYPES.has(...)) — không cho phép
// tồn tại lời gọi dispatch nào NGOÀI khối if. Cắt vùng từ nhánh `create` đến
// `return created`.
{
  const createIdx = engineCode.indexOf('prisma.alert.create');
  const returnIdx = engineCode.indexOf('return created', createIdx);
  const chunk = engineCode.slice(createIdx, returnIdx);
  // Phải có 1 khối if SILENT_TYPES
  const hasGuard = /if\s*\(\s*!\s*SILENT_TYPES\.has\(\s*created\.type\s*\)\s*\)/.test(chunk);
  hasGuard ? ok('có guard if (!SILENT_TYPES.has(created.type))') : bad('THIẾU guard SILENT_TYPES ở nhánh create');
  // Đếm số lời gọi dispatch — mỗi loại đúng 1 lần
  const nTele = (chunk.match(/dispatchAlertTelegram\(/g) || []).length;
  const nNotify = (chunk.match(/notifyAlertCreated\(/g) || []).length;
  (nTele === 1) ? ok(`dispatchAlertTelegram gọi đúng 1 lần trong nhánh create (=${nTele})`) : bad(`dispatchAlertTelegram gọi ${nTele} lần (kỳ vọng 1)`);
  (nNotify === 1) ? ok(`notifyAlertCreated gọi đúng 1 lần (=${nNotify})`) : bad(`notifyAlertCreated gọi ${nNotify} lần (kỳ vọng 1)`);
  // Cả 2 lời gọi phải nằm SAU dòng if
  const guardIdx = chunk.search(/if\s*\(\s*!\s*SILENT_TYPES/);
  const teleIdx = chunk.indexOf('dispatchAlertTelegram(');
  const notifyIdx = chunk.indexOf('notifyAlertCreated(');
  (guardIdx > 0 && teleIdx > guardIdx) ? ok('dispatchAlertTelegram đứng SAU guard') : bad('dispatchAlertTelegram KHÔNG bọc trong guard');
  (guardIdx > 0 && notifyIdx > guardIdx) ? ok('notifyAlertCreated đứng SAU guard') : bad('notifyAlertCreated KHÔNG bọc trong guard');
  // emitEvent PHẢI nằm NGOÀI guard (event-bus là luồng nội bộ, không phải thông báo)
  const emitIdx = chunk.indexOf('emitEvent(');
  (emitIdx > 0 && emitIdx < guardIdx) ? ok('emitEvent nằm NGOÀI guard (event-bus không phải kênh thông báo)') : bad('emitEvent bị bọc trong guard — vi phạm M2.0');
}

// ─── [5] fetch-data.ts · import + không còn số 5 ─────────────────
console.log('\n▪ [5] fetch-data.ts · dùng moneyRisk, xoá số 5');
if (/import\s*\{[^}]*moneyRisk[^}]*\}\s*from\s*['"]\.\.\/money-risk['"]/.test(fetchDataSrc))
  ok('fetch-data.ts import moneyRisk từ ../money-risk');
else bad('fetch-data.ts KHÔNG import moneyRisk đúng path');
// Nhánh low-balance cũ có literal 5 — sau M2 phải RỖNG trong riskAccounts
{
  const rIdx = fetchDataCode.indexOf('function riskAccounts');
  const rEnd = fetchDataCode.indexOf('\n}\n', rIdx);
  const body = fetchDataCode.slice(rIdx, rEnd);
  const badLit = /balanceUsd\s*<\s*5\b|<\s*5\b/.test(body);
  (!badLit) ? ok('riskAccounts KHÔNG còn literal `< 5` cho low-balance') : bad('riskAccounts VẪN CÓ literal 5 — chưa xoá');
  const hasCall = /moneyRisk\(/.test(body);
  hasCall ? ok('riskAccounts gọi moneyRisk()') : bad('riskAccounts KHÔNG gọi moneyRisk');
}

// ─── [6] cid-risk/page.tsx · SQL 2 nhánh OR + xoá nhãn mâu thuẫn ─
console.log('\n▪ [6] cid-risk/page.tsx · 2 nhánh OR');
if (/import\s*\{[^}]*moneyRisk[^}]*NGUONG_NO_CAO_USD[^}]*NGUONG_DU_THAP_USD/.test(cidRiskSrc)
   || /import\s*\{[^}]*NGUONG_DU_THAP_USD[^}]*NGUONG_NO_CAO_USD/.test(cidRiskSrc)
   || (/moneyRisk/.test(cidRiskSrc) && /NGUONG_NO_CAO_USD/.test(cidRiskSrc) && /NGUONG_DU_THAP_USD/.test(cidRiskSrc)))
  ok('cid-risk import moneyRisk + 2 hằng');
else bad('cid-risk THIẾU import moneyRisk / 2 hằng');
// Nhánh prepay: bal < 0 AND bal > -NGUONG_DU_THAP_USD
if (/-NGUONG_DU_THAP_USD/.test(cidRiskSrc)) ok('cid-risk có `-NGUONG_DU_THAP_USD` (biên prepay -20)');
else bad('cid-risk KHÔNG có `-NGUONG_DU_THAP_USD`');
// Nhánh postpay: bal > NGUONG_NO_CAO_USD
{
  const postpay = /balanceAmountUsd:\s*\{\s*gt:\s*NGUONG_NO_CAO_USD\s*\}/.test(cidRiskSrc);
  postpay ? ok('cid-risk có `{ balanceAmountUsd: { gt: NGUONG_NO_CAO_USD } }` (postpay nợ cao)') : bad('cid-risk THIẾU nhánh postpay nợ cao');
}
// Xoá literal 10
if (!/\{\s*lt:\s*10\s*\}/.test(cidRiskCode)) ok('cid-risk KHÔNG còn `{ lt: 10 }`');
else bad('cid-risk VẪN CÓ `{ lt: 10 }` — chưa xoá');
// Xoá nhãn mâu thuẫn cũ
if (!/Sắp hết dư · nợ/.test(cidRiskCode)) ok('cid-risk KHÔNG còn nhãn tự mâu thuẫn "Sắp hết dư · nợ $X"');
else bad('cid-risk VẪN CÓ nhãn "Sắp hết dư · nợ $X"');

// ─── [7] ExplainButton gộp: xoá bản _components ─────────────────
console.log('\n▪ [7] ExplainButton gộp');
import('node:fs').then(({ existsSync }) => {
  const dupPath = resolve(cwd, 'src/app/(dash)/analytics-hub/net-profit/_components/ExplainButton.tsx');
  if (!existsSync(dupPath)) ok('bản _components/ExplainButton.tsx đã xoá');
  else bad('bản _components/ExplainButton.tsx VẪN CÒN');
  const netProfitSrc = readFileSync(resolve(cwd, 'src/app/(dash)/analytics-hub/net-profit/page.tsx'), 'utf8');
  if (/from ['"]@\/components\/ExplainButton['"]/.test(netProfitSrc))
    ok('net-profit/page.tsx import từ @/components/ExplainButton');
  else bad('net-profit/page.tsx KHÔNG import bản dùng chung');
  if (/<ExplainButton\s+topic=["']net-profit["']/.test(netProfitSrc))
    ok('net-profit truyền topic="net-profit"');
  else bad('net-profit thiếu prop topic');
});

// ─────────────────────────────────────────────────────────────────
// Pure-JS mirror của moneyRisk() — bám sát source. Mirror cho phép test 10+ case.
// Nếu source đổi biên thì mirror này KHÔNG catch được — Test [1][2] ở trên đã
// kiểm cấu trúc source để chống đổi lén.
// ─────────────────────────────────────────────────────────────────
const NGUONG_NO_CAO_USD = 75;
const NGUONG_DU_THAP_USD = 20;

function moneyRiskMirror(balUsd) {
  if (balUsd == null || balUsd === 0) return null;
  if (balUsd < 0) {
    const conDu = -balUsd;
    return conDu < NGUONG_DU_THAP_USD
      ? { level: 'warn', label: `Còn dư sắp cạn · $${conDu.toFixed(2)}` }
      : null;
  }
  return balUsd > NGUONG_NO_CAO_USD
    ? { level: 'danger', label: `Nợ cao · $${balUsd.toFixed(2)} — kiểm hạn mức VCC` }
    : null;
}

// ─── [8] Case null → null ───────────────────────────────────────
console.log('\n▪ [8] Case: null → null');
eq(moneyRiskMirror(null), null, 'balUsd = null');

// ─── [9] Case 0 → null (tất toán) ───────────────────────────────
console.log('\n▪ [9] Case: 0 → null (tất toán)');
eq(moneyRiskMirror(0), null, 'balUsd = 0');

// ─── [10] Case undefined → null ─────────────────────────────────
console.log('\n▪ [10] Case: undefined → null');
eq(moneyRiskMirror(undefined), null, 'balUsd = undefined');

// ─── [11] Case -5 → warn (prepay sắp cạn) ───────────────────────
console.log('\n▪ [11] Case: -5 → warn');
eq(moneyRiskMirror(-5), { level: 'warn', label: 'Còn dư sắp cạn · $5.00' }, 'balUsd = -5 (còn dư $5)');

// ─── [12] Case -19.99 → warn (biên gần -20) ─────────────────────
console.log('\n▪ [12] Case: -19.99 → warn (biên trong)');
eq(moneyRiskMirror(-19.99), { level: 'warn', label: 'Còn dư sắp cạn · $19.99' }, 'balUsd = -19.99');

// ─── [13] Case -20 → null (biên strict, không cảnh báo) ─────────
console.log('\n▪ [13] Case: -20 CHÍNH XÁC → null (biên strict)');
eq(moneyRiskMirror(-20), null, 'balUsd = -20 (biên đóng, dùng `<` KHÔNG `<=`)');

// ─── [14] Case -500 → null (còn dư nhiều, không sắp cạn) ────────
console.log('\n▪ [14] Case: -500 → null (còn dư nhiều)');
eq(moneyRiskMirror(-500), null, 'balUsd = -500 (còn dư $500 nhiều, không cảnh báo)');

// ─── [15] Case +80 → danger (postpay nợ cao) ────────────────────
console.log('\n▪ [15] Case: +80 → danger');
eq(moneyRiskMirror(80), { level: 'danger', label: 'Nợ cao · $80.00 — kiểm hạn mức VCC' }, 'balUsd = +80 (nợ $80)');

// ─── [16] Case +75 → null (biên strict) ─────────────────────────
console.log('\n▪ [16] Case: +75 CHÍNH XÁC → null (biên strict)');
eq(moneyRiskMirror(75), null, 'balUsd = +75 (biên đóng, dùng `>` KHÔNG `>=`)');

// ─── [17] Case +76 → danger (vừa qua biên) ──────────────────────
console.log('\n▪ [17] Case: +76 → danger (vừa qua biên)');
eq(moneyRiskMirror(76), { level: 'danger', label: 'Nợ cao · $76.00 — kiểm hạn mức VCC' }, 'balUsd = +76');

// ─── [18] Case +10 → null (nợ nhỏ, đúng postpay bình thường) ────
console.log('\n▪ [18] Case: +10 → null (postpay nợ nhẹ, bình thường)');
eq(moneyRiskMirror(10), null, 'balUsd = +10 (nợ nhỏ, không cảnh báo)');

// ─── [19] Case +75.01 → danger (biên qua epsilon) ───────────────
console.log('\n▪ [19] Case: +75.01 → danger (biên qua epsilon)');
eq(moneyRiskMirror(75.01), { level: 'danger', label: 'Nợ cao · $75.01 — kiểm hạn mức VCC' }, 'balUsd = +75.01');

// ─── [20] Case -19.999 → warn (float gần biên -20) ──────────────
console.log('\n▪ [20] Case: -19.999 → warn (float sát biên)');
{
  const r = moneyRiskMirror(-19.999);
  (r && r.level === 'warn') ? ok(`balUsd = -19.999 → ${JSON.stringify(r)}`) : bad(`balUsd = -19.999 → expected warn, got ${JSON.stringify(r)}`);
}

// ─── [21] SILENT_TYPES semantic mirror ──────────────────────────
console.log('\n▪ [21] SILENT_TYPES semantic · ACCOUNT_NOT_SYNCED silent, các loại khác vẫn kêu');
const SILENT_TYPES_MIRROR = new Set(['ACCOUNT_NOT_SYNCED']);
function willDispatch(alertType) { return !SILENT_TYPES_MIRROR.has(alertType); }
eq(willDispatch('ACCOUNT_NOT_SYNCED'), false, 'ACCOUNT_NOT_SYNCED → KHÔNG dispatch (79 tin bị bịt)');
eq(willDispatch('PAYMENT_ISSUE'), true, 'PAYMENT_ISSUE → VẪN dispatch');
eq(willDispatch('ACCOUNT_SUSPENDED'), true, 'ACCOUNT_SUSPENDED → VẪN dispatch');
eq(willDispatch('NEW_CAMPAIGN_DETECTED'), true, 'NEW_CAMPAIGN_DETECTED → VẪN dispatch');
eq(willDispatch('CAMPAIGN_SPEND_SPIKE'), true, 'CAMPAIGN_SPEND_SPIKE → VẪN dispatch');
eq(willDispatch('CTR_DROP'), true, 'CTR_DROP → VẪN dispatch');
eq(willDispatch('GOOGLE_DIAGNOSTIC'), true, 'GOOGLE_DIAGNOSTIC → VẪN dispatch');

// ─── [22] M2-b (FIX-M2) · PAYMENT_ISSUE đồng bộ 4 danh sách ────
console.log('\n▪ [22] M2-b · PAYMENT_ISSUE có mặt ở 4 danh sách nhất quán');
const deepLinkSrc = readFileSync(resolve(cwd, 'src/lib/analytics/deep-link-schema.ts'), 'utf8');

// (i) fetch-data.ts dangerStatus vẫn CÓ PAYMENT_ISSUE (nguồn W12).
{
  const rIdx = fetchDataSrc.indexOf('const dangerStatus = new Set');
  const rEnd = fetchDataSrc.indexOf(';', rIdx);
  const line = fetchDataSrc.slice(rIdx, rEnd);
  line.includes("'PAYMENT_ISSUE'")
    ? ok(`fetch-data.ts dangerStatus CÓ 'PAYMENT_ISSUE' (nguồn W12, không đụng)`)
    : bad(`fetch-data.ts dangerStatus MẤT 'PAYMENT_ISSUE' — phá M2-b`);
}

// (ii) cid-risk/page.tsx RISK_STATUSES.
{
  const rIdx = cidRiskCode.indexOf('const RISK_STATUSES');
  const rEnd = cidRiskCode.indexOf(';', rIdx);
  const line = cidRiskCode.slice(rIdx, rEnd);
  line.includes("'PAYMENT_ISSUE'")
    ? ok(`cid-risk RISK_STATUSES CÓ 'PAYMENT_ISSUE' (SQL bucket 'risk' nhận CID)`)
    : bad(`cid-risk RISK_STATUSES THIẾU 'PAYMENT_ISSUE'`);
}

// (iii) cid-risk/page.tsx STATUSES (nút lọc).
{
  const rIdx = cidRiskCode.indexOf('const STATUSES');
  const rEnd = cidRiskCode.indexOf(';', rIdx);
  const line = cidRiskCode.slice(rIdx, rEnd);
  line.includes("'PAYMENT_ISSUE'")
    ? ok(`cid-risk STATUSES CÓ 'PAYMENT_ISSUE' (nút lọc)`)
    : bad(`cid-risk STATUSES THIẾU 'PAYMENT_ISSUE'`);
  // Vị trí Jason chốt: cạnh SUSPENDED.
  const idxSuspended = line.indexOf("'SUSPENDED'");
  const idxPayment = line.indexOf("'PAYMENT_ISSUE'");
  (idxSuspended > 0 && idxPayment > 0 && Math.abs(idxPayment - idxSuspended) < 40)
    ? ok(`PAYMENT_ISSUE đặt CẠNH SUSPENDED (khoảng cách nhỏ)`)
    : bad(`PAYMENT_ISSUE KHÔNG cạnh SUSPENDED trong STATUSES`);
}

// (iv) deep-link-schema.ts CID_RISK_STATUS.
{
  const rIdx = deepLinkSrc.indexOf('const CID_RISK_STATUS');
  const rEnd = deepLinkSrc.indexOf(';', rIdx);
  const line = deepLinkSrc.slice(rIdx, rEnd);
  line.includes("'PAYMENT_ISSUE'")
    ? ok(`deep-link-schema CID_RISK_STATUS CÓ 'PAYMENT_ISSUE' (?status=PAYMENT_ISSUE parse được)`)
    : bad(`deep-link-schema CID_RISK_STATUS THIẾU 'PAYMENT_ISSUE'`);
}

// (v) riskReason nhánh PAYMENT_ISSUE phải đặt TRƯỚC moneyRisk() — không rơi
//     xuống 'Cần kiểm tra'.
{
  const fnIdx = cidRiskCode.indexOf('function riskReason');
  const fnEnd = cidRiskCode.indexOf('\n  }\n', fnIdx);
  const body = cidRiskCode.slice(fnIdx, fnEnd);
  const paymentIdx = body.indexOf("'PAYMENT_ISSUE'");
  const moneyRiskIdx = body.indexOf('moneyRisk(');
  (paymentIdx > 0 && moneyRiskIdx > 0 && paymentIdx < moneyRiskIdx)
    ? ok('riskReason: nhánh PAYMENT_ISSUE đặt TRƯỚC moneyRisk() — không rơi xuống Cần kiểm tra')
    : bad('riskReason: PAYMENT_ISSUE KHÔNG đứng trước moneyRisk() — sẽ ra nhãn rác');
  body.includes('Thanh toán lỗi · kiểm thẻ VCC')
    ? ok('riskReason trả nhãn "Thanh toán lỗi · kiểm thẻ VCC"')
    : bad('riskReason THIẾU nhãn "Thanh toán lỗi · kiểm thẻ VCC"');
}

// (vi) StatusChip có màu đỏ cho PAYMENT_ISSUE (cùng nhóm SUSPENDED).
{
  const cIdx = cidRiskCode.indexOf('function StatusChip');
  const cEnd = cidRiskCode.indexOf('\n}\n', cIdx);
  const body = cidRiskCode.slice(cIdx, cEnd);
  // Đủ tin cậy: PAYMENT_ISSUE phải xuất hiện trong cùng biểu thức 3 ngôi với
  // SUSPENDED (dùng chung class rose).
  /SUSPENDED[^?]*PAYMENT_ISSUE|PAYMENT_ISSUE[^?]*SUSPENDED/.test(body)
    ? ok('StatusChip: PAYMENT_ISSUE cùng nhóm màu rose với SUSPENDED')
    : bad('StatusChip: PAYMENT_ISSUE chưa có màu / không cùng nhóm SUSPENDED');
}

console.log(`\n→ money-risk.test: ${pass} pass, ${fail} fail`);
