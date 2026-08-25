// K7c-β · SOURCE-TRUTH GUARD · D132 · D134 · D136 · D137 · D138 · D140e · D141d · E13 · E20 · E21
//
// Kiểm 6 NHÓM cho β (cộng dồn với guard α · α vẫn xanh):
//   (r) HỢP ĐỒNG SHEET LÀ DỮ LIỆU — SHEET_CONTRACTS bảng khai; ÂM: 0 hàm kiểm/
//       đo ngưỡng riêng cho SHEET khác Funds (Funds giữ wrapper cho α compat).
//   (s) LOẠI CÔNG THỨC TỔNG ĐỌC TỪ SHEET — ÂM: 0 chuỗi `=SUM(`/`SUBTOTAL(9,`
//       đóng cứng trong writers/*.ts (đường nới phải qua expandTotalRanges).
//   (t) Project STT skip-child · con TRỐNG · cha kế nhận formula · 0 nơi ghi
//       số tuần tự vào STT · 0 chạm cột tổng AB..AH · 0 tham chiếu
//       renumberProjectStt_ (Code.gs) — E22.
//   (u) Commission-A · khoá offerCode (ÂM: 0 baseCode) · 0 entry khác RECEIVED ·
//       0 ghi cột VNĐ (G) · NOTE namespace lkcrm (ÂM: 0 projectOS).
//   (v) Ads Cost · khoá đủ 3 vế (offerCode × ngày × loaiTk); đột biến bỏ loaiTk
//       ⇒ ĐỎ · Bonus CHỈ ghi cho Loại TK = Ngưỡng (D140e) · 0 chạm H..L ·
//       0 parse `?via=` · TÊN LƯU Ý E20: assert có THAM CHIẾU THẬT tới lib lọc
//       type (import + gọi hàm) — 0 delta không chứng minh có dùng.
//   (w) ĐẾM + BÁO — mọi cổng loại-trừ đều chảy vào report.counters
//       (TÁCH NHÃN, không lẫn "noSettledTx" bình thường với "noAccountType"
//       cần Jason gán) · ÂM: 0 `catch {}` rỗng ở writers.
//
// ≥6 CẶP ĐỘT BIẾN 2 CHIỀU (E13 · người ship chạy + dán RAW):
//   [μ1] preflight.ts: thêm `export function checkProjectHeader` ⇒ (r) ĐỎ
//   [μ2] writers/funds.ts: thay `expandTotalRanges` bằng `=SUM(C4:C${n})` cứng ⇒ (s) ĐỎ
//   [μ3] writers/project.ts: insertChildRow thêm range `Project!A${targetRow}` ⇒ (t) ĐỎ
//   [μ4] writers/commission-a.ts: thay `status: 'RECEIVED'` bằng `status: 'PENDING'` ⇒ (u) ĐỎ
//   [μ5] writers/commission-a.ts: thêm range `Commission!G${rowNumber}` ⇒ (u) ĐỎ
//   [μ6] writers/ads-cost.ts: đổi makeKey signature còn 2 args (bỏ loaiTk) ⇒ (v) ĐỎ
//   [μ7] writers/ads-cost.ts: thêm range `Ads Cost!H${rowNumber}` ⇒ (v) ĐỎ
//   [μ8] writers/ads-cost.ts: bỏ import `filterSettledPayments` ⇒ (v · E20) ĐỎ
//   [μ9] writers/*: thêm `try {...} catch {}` rỗng ⇒ (w) ĐỎ

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

const PREFLIGHT       = join(SRC, 'lib', 'aos-sheet', 'preflight.ts');
const WRITER          = join(SRC, 'lib', 'aos-sheet', 'writer.ts');
const W_FUNDS         = join(SRC, 'lib', 'aos-sheet', 'writers', 'funds.ts');
const W_PROJECT       = join(SRC, 'lib', 'aos-sheet', 'writers', 'project.ts');
const W_COMM_A        = join(SRC, 'lib', 'aos-sheet', 'writers', 'commission-a.ts');
const W_ADS_COST      = join(SRC, 'lib', 'aos-sheet', 'writers', 'ads-cost.ts');
// K7c-β-FIX-1-REV: settled-payments convert từ .ts sang .mjs + .d.mts (luật 8d)
// để test hành vi `kt-k7c-beta-settled-net.test.mjs` chạy trực tiếp.
const SETTLED_LIB     = join(SRC, 'lib', 'aos-sheet', 'settled-payments.mjs');
// K7c-β-FIX-1: helper thuần cho phần CHỌN + XÂY công thức tổng (luật 8d).
const TOTAL_FORMULA_LIB = join(SRC, 'lib', 'aos-sheet', 'sheet-total-formula.mjs');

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

console.log('\n▶ kt/K7c-β · writers Project · Commission-A · Ads Cost + hợp đồng sheet · source-truth guard');

for (const f of [PREFLIGHT, WRITER, W_FUNDS, W_PROJECT, W_COMM_A, W_ADS_COST, SETTLED_LIB, TOTAL_FORMULA_LIB]) {
  assert(existsSync(f), `file tồn tại: ${f.replace(ROOT, '')}`);
}

const preflightRaw     = readFileSync(PREFLIGHT, 'utf8');
const preflightSrc     = stripComments(preflightRaw);
const writerSrc        = stripComments(readFileSync(WRITER, 'utf8'));
const fundsRaw         = readFileSync(W_FUNDS, 'utf8');
const fundsSrc         = stripComments(fundsRaw);
const projectRaw       = readFileSync(W_PROJECT, 'utf8');
const projectSrc       = stripComments(projectRaw);
const commARaw         = readFileSync(W_COMM_A, 'utf8');
const commASrc         = stripComments(commARaw);
const adsRaw           = readFileSync(W_ADS_COST, 'utf8');
const adsSrc           = stripComments(adsRaw);
const settledSrc       = stripComments(readFileSync(SETTLED_LIB, 'utf8'));
const totalFormulaSrc  = stripComments(readFileSync(TOTAL_FORMULA_LIB, 'utf8'));

// ── (r) HỢP ĐỒNG SHEET LÀ DỮ LIỆU ───────────────────────────────────────
console.log('\n(r) hợp đồng sheet dạng dữ liệu · SHEET_CONTRACTS bảng khai');
{
  // DƯƠNG: SHEET_CONTRACTS export tồn tại với ≥ 4 entry (Funds/Project/CommissionA/AdsCost)
  assert(/export\s+const\s+SHEET_CONTRACTS\s*=/.test(preflightSrc),
    'preflight.ts export SHEET_CONTRACTS');
  // Đếm entry: mỗi key sheet là một dòng bảng khai. Bắt các label "Funds:", "Project:", "CommissionA:", "AdsCost:"
  const entryLabels = ['Funds:', 'Project:', 'CommissionA:', 'AdsCost:'];
  const contractsBlockMatch = preflightSrc.match(/SHEET_CONTRACTS\s*=\s*\{([\s\S]*?)\}\s*as const\s+satisfies/);
  const contractsBlock = contractsBlockMatch ? contractsBlockMatch[1] : '';
  for (const label of entryLabels) {
    assert(contractsBlock.includes(label),
      `SHEET_CONTRACTS có entry "${label}" (thêm sheet = thêm 1 dòng · §0.1e · D133b)`);
  }
  // DƯƠNG: hàm chung tồn tại (checkSheetHeader, measureSheetThresholds, expandTotalRanges)
  assert(/\bexport\s+async\s+function\s+checkSheetHeader\s*\(/.test(preflightSrc),
    'preflight.ts export checkSheetHeader (generic)');
  assert(/\bexport\s+async\s+function\s+measureSheetThresholds\s*\(/.test(preflightSrc),
    'preflight.ts export measureSheetThresholds (generic)');
  assert(/\bexport\s+async\s+function\s+expandTotalRanges\s*\(/.test(preflightSrc),
    'preflight.ts export expandTotalRanges (β mới · đọc-loại-từ-sheet)');
  // ÂM: 0 hàm `checkXHeader` / `measureXThresholds` riêng cho X khác Funds.
  // Cho phép: checkSheetHeader (generic) + checkFundsHeader (α wrapper).
  // Cấm: checkProjectHeader, checkAdsCostHeader, measureAdsCostThresholds, v.v.
  const checkExports = (preflightSrc.match(/\bexport\s+async\s+function\s+check(\w+)Header\s*\(/g) ?? [])
    .map((s) => s.replace(/.*check(\w+)Header.*/, '$1'));
  const allowedCheck = new Set(['Sheet', 'Funds']);
  const badCheck = checkExports.filter((n) => !allowedCheck.has(n));
  assert(badCheck.length === 0,
    `preflight.ts KHÔNG có hàm checkXHeader riêng cho sheet khác Funds (đếm ${badCheck.length}: ${badCheck.join(',')})`);
  const measureExports = (preflightSrc.match(/\bexport\s+async\s+function\s+measure(\w+)Thresholds\s*\(/g) ?? [])
    .map((s) => s.replace(/.*measure(\w+)Thresholds.*/, '$1'));
  const allowedMeasure = new Set(['Sheet', 'Funds']);
  const badMeasure = measureExports.filter((n) => !allowedMeasure.has(n));
  assert(badMeasure.length === 0,
    `preflight.ts KHÔNG có hàm measureXThresholds riêng cho sheet khác Funds (đếm ${badMeasure.length}: ${badMeasure.join(',')})`);
}

// ── (s) LOẠI CÔNG THỨC TỔNG ĐỌC TỪ SHEET ────────────────────────────────
console.log('\n(s) loại công thức tổng ĐỌC từ sheet · 0 chuỗi cứng trong writers');
{
  // ÂM: writers/*.ts KHÔNG chứa chuỗi `=SUM(` hoặc `SUBTOTAL(9,`.
  // Chỉ preflight.ts được xây các chuỗi này (trong expandTotalRanges).
  const writers = [
    { name: 'funds', src: fundsSrc },
    { name: 'project', src: projectSrc },
    { name: 'commission-a', src: commASrc },
    { name: 'ads-cost', src: adsSrc },
  ];
  for (const w of writers) {
    const sumHits = (w.src.match(/=SUM\s*\(/g) ?? []).length;
    const subHits = (w.src.match(/SUBTOTAL\s*\(\s*9\s*,/g) ?? []).length;
    assert(sumHits === 0,
      `writers/${w.name}.ts KHÔNG có chuỗi "=SUM(" cứng (đếm ${sumHits}) — phải qua expandTotalRanges`);
    assert(subHits === 0,
      `writers/${w.name}.ts KHÔNG có chuỗi "SUBTOTAL(9," cứng (đếm ${subHits})`);
  }
  // DƯƠNG: expandTotalRanges phải xây cả 2 loại (SUM và SUBTOTAL) — đọc-loại-từ-sheet.
  // FIX-2 tinh thần: neo cú pháp `\b` để chống prefix-rename.
  assert(/\bexpandTotalRanges\s*\(/.test(preflightSrc),
    'preflight.ts có định nghĩa expandTotalRanges (neo cú pháp \\b)');
  // 🟥 FIX-1 · phần XÂY chuỗi công thức tổng dời sang sheet-total-formula.mjs
  // (luật 8d · testable qua kt-k7c-beta-total-formula.test.mjs).
  assert(/=SUBTOTAL\(9,/.test(totalFormulaSrc),
    'sheet-total-formula.mjs (buildTotalFormula) có xây chuỗi =SUBTOTAL(9,) khi cần (FIX-1 · luật 8d)');
  assert(/=SUM\(/.test(totalFormulaSrc),
    'sheet-total-formula.mjs (buildTotalFormula) có xây chuỗi =SUM() khi cần');
  // ÂM · FIX-1: chuỗi cứng KHÔNG được đóng cứng ở preflight.ts (đã dời sang .mjs)
  //   Chỉ 1 chỗ trong preflight = comment re-export "SUBTOTAL" tên hàm — bỏ qua.
  //   Kiểm chặt: 0 chuỗi `=SUBTOTAL(9,` hoặc `=SUM(` trong body preflight sau stripComments.
  const preflightSumLits = (preflightSrc.match(/=SUM\(/g) ?? []).length;
  const preflightSubLits = (preflightSrc.match(/=SUBTOTAL\(9,/g) ?? []).length;
  assert(preflightSumLits === 0,
    `preflight.ts KHÔNG chứa chuỗi cứng =SUM( sau stripComments (đếm ${preflightSumLits}) — phần xây đã dời sang .mjs`);
  assert(preflightSubLits === 0,
    `preflight.ts KHÔNG chứa chuỗi cứng =SUBTOTAL(9, sau stripComments (đếm ${preflightSubLits})`);
  // DƯƠNG · FIX-1: preflight IMPORT + GỌI buildTotalFormula (E20 · tham chiếu THẬT)
  assert(/from\s+['"]\.\/sheet-total-formula\.mjs['"]/.test(preflightSrc),
    'preflight.ts IMPORT từ ./sheet-total-formula.mjs (FIX-1 · luật 8d)');
  assert(/\bbuildTotalFormula\s*\(/.test(preflightSrc),
    'preflight.ts GỌI buildTotalFormula(...) — assert có tham chiếu THẬT (E20)');
  assert(/\bdetectSumFunction\s*\(/.test(preflightSrc),
    'preflight.ts GỌI detectSumFunction(...) — assert có tham chiếu THẬT (E20)');
  // Kiểm nguồn thật của .mjs: export đúng 2 hàm với neo cú pháp \b (chống prefix-rename)
  assert(/\bexport\s+function\s+detectSumFunction\s*\(/.test(totalFormulaSrc),
    'sheet-total-formula.mjs export function detectSumFunction (neo \\b · chống prefix-rename)');
  assert(/\bexport\s+function\s+buildTotalFormula\s*\(/.test(totalFormulaSrc),
    'sheet-total-formula.mjs export function buildTotalFormula (neo \\b)');
  // DƯƠNG: mỗi writer GỌI expandTotalRanges hoặc dùng thin wrapper qua contract.
  for (const w of writers) {
    assert(/\bexpandTotalRanges\s*\(/.test(w.src),
      `writers/${w.name}.ts GỌI expandTotalRanges (neo cú pháp \\b) — nới đúng loại`);
  }
}

// ── (t) PROJECT · STT skip-child · 0 chạm cột tổng · 0 renumberProjectStt_ ─
console.log('\n(t) Project · STT skip-child · con trống · 0 chạm AB..AH');
{
  // DƯƠNG: buildParentSttFormula có 2 nhánh (immediately_prev là cha vs con)
  assert(/`=A\$\{[^}]*\}\+1`/.test(projectSrc),
    'project.ts có formula `=A${...}+1` cho cha kế (prev là cha)');
  assert(/`=IFERROR\(A\$\{[^}]*\}\+1,""\)`/.test(projectSrc),
    'project.ts có formula `=IFERROR(A${...}+1,"")` cho cha kế (prev là con)');
  // DƯƠNG: insertChildRow ghi range B..AA + AI — KHÔNG range A.
  // Function body dài + có nested braces (object literal) ⇒ match tới marker
  // kết thúc thay vì `\n}` (bắt inner brace). Marker: đến function tiếp theo.
  const insertChildStart = projectSrc.indexOf('async function insertChildRow');
  assert(insertChildStart > 0, 'project.ts có async function insertChildRow');
  if (insertChildStart > 0) {
    const nextFnIdx = projectSrc.search(/\n(async\s+function|export\s+function|function\s+[a-z])/);
    const body = projectSrc.slice(insertChildStart, nextFnIdx > insertChildStart ? nextFnIdx : insertChildStart + 3000);
    // ÂM: 0 range Project!A${targetRow} — con để trống STT (STT là công thức, không đụng)
    const aRangeHits = (body.match(/Project!A\$\{targetRow\}/g) ?? []).length;
    assert(aRangeHits === 0,
      `project.ts insertChildRow KHÔNG ghi range Project!A\${targetRow} (con trống STT · đếm ${aRangeHits})`);
    // DƯƠNG: có range B..AA
    assert(/Project!B\$\{targetRow\}:AA\$\{targetRow\}/.test(body),
      'project.ts insertChildRow ghi range B..AA (hồ sơ + affiliate)');
    // DƯƠNG: có insertDimension với inheritFromBefore (copy FORMAT + DV từ dòng trên)
    assert(/inheritFromBefore:\s*true/.test(body),
      'project.ts insertChildRow dùng inheritFromBefore:true (copy FORMAT + DATA_VALIDATION)');
  }
  // ÂM: 0 tham chiếu `renumberProjectStt_` (từ Code.gs — E22 phá công thức skip-child)
  assert(!/renumberProjectStt_/.test(projectSrc),
    'project.ts KHÔNG tham chiếu renumberProjectStt_ (E22 · CẤM bê khuôn Code.gs phá công thức)');
  // ÂM: 0 ghi vào cột tổng AB..AH của Project (K7c-2 · CẤM)
  const forbiddenColRanges = /Project!(AB|AC|AD|AE|AF|AG|AH)\$?\{?[^:]*\}?/g;
  const forbHits = (projectSrc.match(forbiddenColRanges) ?? [])
    .filter((s) => !/AA/.test(s)); // exclude "AA" false positives
  // Only count as bad if it's in `range: '...'` context
  const forbCtx = (projectSrc.match(/range:\s*`Project!(AB|AC|AD|AE|AF|AG|AH)[^`]*`/g) ?? []);
  assert(forbCtx.length === 0,
    `project.ts KHÔNG ghi range Project!AB..AH (cột tổng · K7c-2 · CẤM · đếm ${forbCtx.length})`);
  // DƯƠNG: upsertOfferRow chia range thành B..AA + AI (bỏ A và AB..AH)
  const upsertStart = projectSrc.indexOf('async function upsertOfferRow');
  assert(upsertStart > 0, 'project.ts có async function upsertOfferRow');
  if (upsertStart > 0) {
    // Tìm function tiếp theo SAU upsertOfferRow (không phải trước)
    const afterUpsert = projectSrc.slice(upsertStart + 30);
    const nextFnRel = afterUpsert.search(/\n(async\s+function|export\s+function|function\s+[a-z])/);
    const bodyEnd = nextFnRel > 0 ? upsertStart + 30 + nextFnRel : upsertStart + 3000;
    const body = projectSrc.slice(upsertStart, bodyEnd);
    assert(/Project!B\$\{[^}]*\}:AA\$\{[^}]*\}/.test(body),
      'project.ts upsertOfferRow ghi range B..AA');
    assert(/Project!AI\$\{[^}]*\}/.test(body),
      'project.ts upsertOfferRow ghi range AI (Người tạo)');
    const aWriteInUpsert = (body.match(/Project!A\$\{[^}]*\}[^:]/g) ?? []).length;
    assert(aWriteInUpsert === 0,
      `project.ts upsertOfferRow KHÔNG ghi range Project!A\${...} — STT auto không đụng khi upsert (đếm ${aWriteInUpsert})`);
  }
}

// ── (u) COMMISSION-A · khoá offerCode · CHỈ RECEIVED · 0 ghi G · NOTE lkcrm ─
console.log('\n(u) Commission-A · offerCode × Tháng · chỉ RECEIVED · 0 ghi G · NOTE lkcrm');
{
  // DƯƠNG: khoá gộp = `${offerCode}_${monthYm}` — offerCode, không baseCode
  assert(/`\$\{offerCode\}_\$\{monthYm\}`/.test(commASrc),
    'commission-a.ts khoá gộp là `${offerCode}_${monthYm}` (offerCode, không baseCode · D137b)');
  // ÂM: 0 tham chiếu `baseCode` trong commission-a.ts (offerCode SCI ≠ SCI_02)
  assert(!/\bbaseCode\b/.test(commASrc),
    'commission-a.ts KHÔNG tham chiếu baseCode (khoá là offerCode · D137b)');
  // DƯƠNG: filter status: 'RECEIVED'
  assert(/status:\s*['"]RECEIVED['"]/.test(commASrc),
    'commission-a.ts filter status: "RECEIVED" (D136a · chỉ entries đã nhận)');
  // ÂM: 0 filter PENDING/APPROVED/DECLINED
  const otherStatus = (commASrc.match(/status:\s*['"](PENDING|APPROVED|DECLINED)['"]/g) ?? []);
  assert(otherStatus.length === 0,
    `commission-a.ts KHÔNG filter status ngoài RECEIVED (đếm ${otherStatus.length})`);
  // ÂM: 0 write to Commission!G${...} (G = Comm (vnđ) = CÔNG THỨC · D138c)
  const gWrites = (commASrc.match(/Commission!G\$\{[^}]*\}/g) ?? []);
  assert(gWrites.length === 0,
    `commission-a.ts KHÔNG ghi range Commission!G\${...} (G là công thức Comm (vnđ) · D138c · đếm ${gWrites.length})`);
  // DƯƠNG: NOTE namespace 'lkcrm'
  assert(/NOTE_NAMESPACE\s*=\s*['"]lkcrm['"]/.test(commASrc),
    'commission-a.ts NOTE_NAMESPACE = "lkcrm" (D136b)');
  // ÂM: 0 tham chiếu 'projectOS' (namespace bên kia)
  assert(!/['"]projectOS['"]/.test(commASrc),
    'commission-a.ts KHÔNG dùng namespace "projectOS" (D136b · tranh chấp khi Jason mở cổng sheet thật)');
  // DƯƠNG: NOTE JSON có { lkcrm: true, key: ... }
  assert(/JSON\.stringify\(\{\s*\[NOTE_NAMESPACE\]:\s*true/.test(commASrc),
    'commission-a.ts NOTE JSON có shape { [lkcrm]: true, key: "<offerCode>_<YYYY-MM>" }');
  // ÂM: 0 ghi cột range A hoặc B lẻ ngoài INSERT (upsert bỏ A STT)
  // upsert chỉ ghi B..F + H..I — kiểm tra bằng grep các range trong upsert body
  const upsertBlock = commASrc.match(/if\s*\(upserts\.length\s*>\s*0\)\s*\{[\s\S]*?await sheets\.spreadsheets\.values\.batchUpdate/);
  if (upsertBlock) {
    const body = upsertBlock[0];
    assert(/Commission!B\$\{rowNumber\}:F\$\{rowNumber\}/.test(body),
      'commission-a.ts upsert ghi range Commission!B..F (Ngày nhận · Mã · Tên · Comm $ · Rate bán)');
    assert(/Commission!H\$\{rowNumber\}:I\$\{rowNumber\}/.test(body),
      'commission-a.ts upsert ghi range Commission!H..I (Ngày bán · Ghi Chú)');
  }
  // DƯƠNG: currency filter — chỉ USD được đưa vào group, khác USD ⇒ counter
  assert(/counters\[\s*['"`]commissionSkippedByCurrency\.\$/.test(commASrc) ||
         /commissionSkippedByCurrency\.\$\{/.test(commASrc),
    'commission-a.ts đếm entry currency khác USD qua commissionSkippedByCurrency.<code> (D142 · RULE-3)');
  // ÂM: 0 `?? 0` hoặc `|| 0` ngay sau amountToUsd/quy đổi (D142 luật 11)
  assert(!/amountToUsd\s*\([^)]*\)\s*\?\?\s*0/.test(commASrc),
    'commission-a.ts KHÔNG `amountToUsd(...) ?? 0` (D142 · CẤM biến null thành 0)');
}

// ── (v) ADS COST · khoá 3 vế · Bonus chỉ Ngưỡng · 0 chạm H..L · 0 ?via= · E20 lib ref ─
console.log('\n(v) Ads Cost · khoá 3 vế · Bonus chỉ Ngưỡng · 0 H..L · lib settled-payments có tham chiếu THẬT');
{
  // DƯƠNG: makeKey signature có 3 tham số (offerCode, dateStr, loaiTk)
  const makeKeyDef = adsSrc.match(/function\s+makeKey\s*\(([^)]*)\)/);
  assert(makeKeyDef != null, 'ads-cost.ts có function makeKey(...)');
  if (makeKeyDef) {
    const params = makeKeyDef[1].split(',').map((s) => s.trim()).filter(Boolean);
    assert(params.length === 3,
      `ads-cost.ts makeKey có đúng 3 tham số (offerCode × dateStr × loaiTk · D137a · đếm ${params.length}: ${params.join(', ')})`);
    // DƯƠNG: có mention "loaiTk" trong signature (tên tường minh)
    assert(/loaiTk|loaitk/.test(makeKeyDef[1]),
      'ads-cost.ts makeKey signature có tham số loaiTk (khoá phải chứa Loại TK · M11-a)');
  }
  // DƯƠNG: gọi makeKey với 3 args ở call sites
  const makeKeyCalls = (adsSrc.match(/makeKey\s*\(([^)]*)\)/g) ?? []);
  // Loại bỏ định nghĩa function makeKey(...)
  const callInvocations = makeKeyCalls.filter((s) => !/function\s+makeKey/.test(s));
  for (const call of callInvocations) {
    const argsStr = call.replace(/^makeKey\s*\(/, '').replace(/\)$/, '');
    const args = argsStr.split(',').map((s) => s.trim()).filter(Boolean);
    assert(args.length === 3,
      `ads-cost.ts gọi makeKey với 3 args (đếm ${args.length}: ${call})`);
  }
  // ÂM: 0 ghi range Ads Cost!H..L (công thức của sheet · CẤM · D134b)
  const hlColWrites = (adsSrc.match(/['"`]Ads Cost!(H|I|J|K|L)\$?\{?/g) ?? []);
  assert(hlColWrites.length === 0,
    `ads-cost.ts KHÔNG ghi range Ads Cost!H..L (5 cột công thức · CẤM · D134b · đếm ${hlColWrites.length})`);
  // DƯƠNG: có ghi range Ads Cost!B..G (5 cột NHẬP)
  assert(/Ads Cost!B\$\{rowNumber\}:G\$\{rowNumber\}/.test(adsSrc),
    'ads-cost.ts ghi range Ads Cost!B..G (Ngày · Mã · Tên · Loại · Pay · Bonus)');
  // ÂM: 0 parse `?via=` (dùng affiliateOfferId FK · D139b · cấm parse lần 2)
  assert(!/\?via=/.test(adsSrc),
    'ads-cost.ts KHÔNG parse ?via= (dùng GoogleAdsAccount.affiliateOfferId FK · D139b · INV-1)');
  // DƯƠNG: dùng affiliateOfferId FK
  assert(/affiliateOfferId/.test(adsSrc),
    'ads-cost.ts dùng affiliateOfferId (FK denormalized · D139b)');
  // 🟥 FIX-1-REV · D143c · Bonus writing KHÔI PHỤC — MASTER RÚT yêu cầu bỏ.
  //   Ngày Bonus = ngày CUỐI settled (D143a). Bonus = Total Ads − Total Pay
  //   với Total Pay là CHÍNH con số Pay col F (MỘT NGUỒN — D143c LUẬT MẸ).
  //   Bonus CHỈ ghi cho Ngưỡng (D140e), loại khác trống, bonus dương ở non-Ngưỡng
  //   ⇒ counter tách nhãn.
  // §ACCTYPE-2AXIS · D260 (25/08) · Bonus quyết bởi TRỤC TRÁCH NHIỆM (cột account),
  // KHÔNG bởi tên Loại TK. Assertion cũ `loaiTk === 'Ngưỡng'` đã lỗi thời — cook
  // §ACCTYPE-2AXIS thay bằng `acc.payResponsibility === 'Ngưỡng'`.
  assert(/acc\.payResponsibility\s*===\s*['"]Ngưỡng['"]/.test(adsSrc),
    'ads-cost.ts có branch acc.payResponsibility === "Ngưỡng" cho Bonus (D260 · thay loaiTk === Ngưỡng)');
  // DƯƠNG: counter tách nhãn adsCostBonusPositiveAtNonNguong (D140e detect gán sai loại)
  assert(/adsCostBonusPositiveAtNonNguong/.test(adsSrc),
    'ads-cost.ts đếm bonus dương ở CID không Ngưỡng qua adsCostBonusPositiveAtNonNguong (D140e signal)');
  // DƯƠNG: perPeriodBonus[] để gán Bonus vào ngày CUỐI kỳ (D143a)
  assert(/perPeriodBonus/.test(adsSrc),
    'ads-cost.ts có perPeriodBonus[] — gán Bonus vào ngày cuối kỳ (D143a)');
  assert(/\bbonusKy\b/.test(adsSrc),
    'ads-cost.ts tính bonusKy = netCost − Total Pay (D143c)');
  // 🟥 D143c · MỘT NGUỒN cho vế trừ: dùng sumSettledPaymentsNet (Σ payAmountOf),
  //   CẤM p.paymentsGross (DB field · không trừ refund · trừ nhầm số)
  assert(/sumSettledPaymentsNet\s*\(/.test(adsSrc),
    'ads-cost.ts GỌI sumSettledPaymentsNet(...) — vế trừ dùng NET (D143c · MỘT NGUỒN)');
  assert(/from\s+['"]\.\.\/settled-payments\.mjs['"]/.test(adsSrc),
    'ads-cost.ts IMPORT từ ../settled-payments.mjs (chuyển .ts→.mjs · luật 8d)');
  // ÂM · CRITICAL: 0 tham chiếu p.paymentsGross HAY paymentsGross trong đường
  //   tính bonus (D143c · cấm trừ nhầm số). Loại trừ vế comment header (raw).
  assert(!/p\.paymentsGross/.test(adsSrc),
    'ads-cost.ts KHÔNG đọc p.paymentsGross (D143c · CẤM · trừ nhầm số, dùng sumSettledPaymentsNet)');
  // ÂM: 0 nhánh ghi Bonus khi tập settled rỗng — vòng `settled.length === 0`
  //   đã continue với counter noSettledTx TRƯỚC khi tính bonusKy.
  //   Neo cú pháp: bonusKy tính SAU khi perDayPay.size > 0 check (thứ tự).
  const noSettledIdx = adsSrc.search(/\bperDayPay\.size\s*===\s*0/);
  const bonusKyIdx = adsSrc.search(/\bbonusKy\s*=/);
  assert(noSettledIdx > 0 && bonusKyIdx > 0 && noSettledIdx < bonusKyIdx,
    `ads-cost.ts kiểm perDayPay.size===0 TRƯỚC khi tính bonusKy (thứ tự · noSettled@${noSettledIdx} · bonusKy@${bonusKyIdx})`);
  // DƯƠNG · D143a · Ngày Bonus = ngày CUỐI trong perDayPay (sorted, last)
  assert(/sortedDates\s*=\s*Array\.from\(perDayPay\.keys\(\)\)\.sort\(\)/.test(adsSrc),
    'ads-cost.ts ngày Bonus = ngày cuối tập settled (Array.from(perDayPay.keys()).sort() · D143a)');
  // DƯƠNG · Bonus col G: ghi bonus khi > 0, trống khi <= 0 (D143 · D127b · cấm 0 giả)
  //   Đọc RAW để bắt cả comment marker D143a
  assert(/g\.bonus\s*>\s*0\s*\?\s*g\.bonus\s*:\s*''/.test(adsRaw)
      || /group\.bonus\s*>\s*0\s*\?\s*group\.bonus\s*:\s*''/.test(adsRaw),
    'ads-cost.ts ghi Bonus col G: `g.bonus > 0 ? g.bonus : ""` (D143a · cấm 0 giả)');
  // DƯƠNG (E20 · MASTER siết): tham chiếu THẬT tới lib settled-payments
  //   Không chỉ 0 delta — phải IMPORT + GỌI hàm. FIX-2 tinh thần \b + so vị trí.
  // FIX-1-REV · Đã kiểm ở dòng 341 (settled-payments.mjs). Dòng này giữ để
  // duy trì count assertion — check exists (không loại trừ .mjs extension).
  assert(/from\s+['"]\.\.\/settled-payments(?:\.mjs)?['"]/.test(adsSrc),
    'ads-cost.ts IMPORT từ ../settled-payments (E20 · assert có tham chiếu THẬT · chấp nhận cả .mjs)');
  const filterCallIdx = adsSrc.search(/\bfilterSettledPayments\s*\(/);
  assert(filterCallIdx > 0,
    'ads-cost.ts GỌI filterSettledPayments(...) — assert có tham chiếu ĐI VÀO logic (không chỉ import cho có)');
  // Neo cú pháp: lib phải export đúng tên (chống prefix-rename → E13 · α-FIX-2)
  assert(/\bexport\s+function\s+filterSettledPayments\s*\(/.test(settledSrc),
    'settled-payments.ts export function filterSettledPayments (neo cú pháp \\b)');
  assert(/\bexport\s+const\s+SETTLED_PAYMENT_TYPES\b/.test(settledSrc),
    'settled-payments.ts export SETTLED_PAYMENT_TYPES (neo cú pháp \\b)');
  // ÂM: tập type phải chứa ĐỦ 5 loại — 0 nới, 0 bớt (đột biến đổi tập ⇒ ĐỎ)
  for (const typ of ['Threshold charge', 'Monthly charge', 'Manual payment', 'Automatic payment', 'Payment']) {
    assert(settledSrc.includes(`'${typ}'`),
      `settled-payments.ts có type "${typ}" (5/5 payment types · soi gương LPP parser v0.9.0)`);
  }
}

// ── (w) ĐẾM + BÁO · 0 catch rỗng · counter tách nhãn ─────────────────────
console.log('\n(w) ĐẾM + BÁO · counter tách nhãn · 0 catch rỗng');
{
  // DƯƠNG: WriteReport có field `counters: Record<string, number>`
  assert(/counters:\s*Record<string,\s*number>/.test(writerSrc),
    'writer.ts WriteReport có field counters: Record<string, number> (RULE-3 · tách nhãn)');
  assert(/counters:\s*\{\}/.test(writerSrc),
    'writer.ts khởi tạo report.counters = {}');
  // ÂM: writers KHÔNG có `catch {}` rỗng (E20 · guard `l` α)
  const writers = [
    { name: 'funds', src: fundsSrc },
    { name: 'project', src: projectSrc },
    { name: 'commission-a', src: commASrc },
    { name: 'ads-cost', src: adsSrc },
  ];
  for (const w of writers) {
    // Match `catch (X) {}` hoặc `catch { }` với thân TRỐNG (chỉ whitespace)
    const emptyCatch = (w.src.match(/catch\s*(?:\([^)]*\))?\s*\{\s*\}/g) ?? []);
    assert(emptyCatch.length === 0,
      `writers/${w.name}.ts KHÔNG có catch {} rỗng (đếm ${emptyCatch.length}) — mọi lỗi phải báo qua warnings hoặc throw`);
  }
  // DƯƠNG: các cổng skip ở ads-cost.ts phải push vào report.counters (tách nhãn)
  assert(/adsCostSkippedByGate\.noAccountType/.test(adsSrc),
    'ads-cost.ts đếm noAccountType (WARNING · cần Jason gán)');
  assert(/adsCostSkippedByGate\.noAffiliateOffer/.test(adsSrc),
    'ads-cost.ts đếm noAffiliateOffer (WARNING · INV-1 cấm pro-rata)');
  assert(/adsCostSkippedByGate\.noSettledTx/.test(adsSrc),
    'ads-cost.ts đếm noSettledTx (INFO · bình thường · không lẫn warnings)');
  // DƯƠNG: MASTER siết — noSettledTx KHÔNG được push vào warnings (bình thường)
  const noSettledIdx = adsSrc.indexOf('noSettledTx');
  if (noSettledIdx > 0) {
    // Kiểm tra 200 ký tự quanh vị trí noSettledTx: KHÔNG có report.warnings.push
    const window = adsSrc.slice(Math.max(0, noSettledIdx - 200), noSettledIdx + 200);
    const hasWarningPush = /report\.warnings\.push/.test(window);
    assert(!hasWarningPush,
      'ads-cost.ts noSettledTx KHÔNG push vào report.warnings (bình thường · MASTER T6 siết · không lẫn nhãn)');
  }
  // DƯƠNG: noAccountType VÀ noAffiliateOffer push vào warnings (bất thường · cần Jason)
  const noAccIdx = adsSrc.indexOf('noAccountType');
  if (noAccIdx > 0) {
    const window = adsSrc.slice(noAccIdx, noAccIdx + 500);
    assert(/report\.warnings\.push/.test(window),
      'ads-cost.ts noAccountType PUSH vào warnings (cần Jason gán · bất thường)');
  }
}

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
