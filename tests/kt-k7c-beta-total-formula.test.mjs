// K7c-β-FIX-1 · TEST HÀNH VI cho `sheet-total-formula.mjs`
// (MASTER T6 · rào tính chất "ĐỌC loại → GIỮ loại" mà (s) guard cú pháp không
// canh được).
//
// (s) guard cú pháp chỉ cấm chuỗi cứng ở writers/ và đòi preflight có xuất hiện
// chuỗi `=SUBTOTAL(9,` — nhưng KHÔNG canh:
//   • đọc SUBTOTAL ⇒ ra SUBTOTAL (không phải SUM giả bên trong)
//   • đọc SUM ⇒ ra SUM (không phải SUBTOTAL giả)
//   • đọc =G3/C3 ⇒ SKIP (rate hiệu dụng — không phải loại tổng cần nới)
//   • cell rỗng ⇒ SKIP (Founder đã xoá công thức của họ — 0 tự tạo)
//
// Test HÀNH VI import chính NGUỒN THẬT `.mjs` (luật 8d) — không mirror inline
// (luật 8d E20 hệ quả 2 · guard mirror ghim hàm chết tại chỗ).
//
// ≥1 CẶP ĐỘT BIẾN 2 CHIỀU (E13): mutation "ép luôn trả =SUM(...)" ⇒ 2 ca
// SUBTOTAL ĐỎ.

import { detectSumFunction, buildTotalFormula } from '../src/lib/aos-sheet/sheet-total-formula.mjs';

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assertEq(actual, expected, msg) {
  if (actual === expected) ok(`${msg} · got ${JSON.stringify(actual)}`);
  else bad(`${msg} · expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

console.log('\n▶ kt/K7c-β-FIX-1 · sheet-total-formula · test hành vi');

// ── (I) detectSumFunction — 8 ca (đọc từ sheet, KHÔNG mock API) ─────────
console.log('\n(I) detectSumFunction — đọc loại từ chuỗi công thức');
{
  // ca1 · =SUM(...) ⇒ 'SUM' — bản chuẩn Funds C3, Commission E3
  assertEq(detectSumFunction('=SUM(C4:C24)'), 'SUM',
    'ca1 · =SUM(C4:C24) đọc ra SUM (Funds bản chuẩn C3)');
  // ca2 · =SUBTOTAL(9,...) ⇒ 'SUBTOTAL' — bản chuẩn Ads Cost F1/G1/J1/K1/L1
  assertEq(detectSumFunction('=SUBTOTAL(9,F$4:F$401)'), 'SUBTOTAL',
    'ca2 · =SUBTOTAL(9,F$4:F$401) đọc ra SUBTOTAL (Ads Cost bản chuẩn F1)');
  // ca3 · =G3/C3 (rate hiệu dụng — KHÔNG phải loại tổng) ⇒ null
  assertEq(detectSumFunction('=G3/C3'), null,
    'ca3 · =G3/C3 (Funds rate F3 · Commission F3) ⇒ null (SKIP · không phải loại tổng)');
  // ca4 · cell rỗng (Founder đã xoá công thức) ⇒ null
  assertEq(detectSumFunction(''), null,
    'ca4 · cell rỗng (Founder xoá công thức) ⇒ null (SKIP · không tự tạo)');
  // ca5 · SUBTOTAL(1,...) không phải SUM ignore hidden (là AVG) ⇒ null
  assertEq(detectSumFunction('=SUBTOTAL(1,A4:A10)'), null,
    'ca5 · SUBTOTAL(1,…) = AVG ⇒ null (chỉ SUBTOTAL(9,…) mới là "loại tổng")');
  // ca6 · null input (defensive) ⇒ null
  assertEq(detectSumFunction(null), null, 'ca6 · null input ⇒ null');
  assertEq(detectSumFunction(undefined), null, 'ca6b · undefined input ⇒ null');
  // ca7 · công thức khác (VD =A1*B1) ⇒ null
  assertEq(detectSumFunction('=A1*B1'), null, 'ca7 · =A1*B1 (multiply) ⇒ null');
  // ca8 · lowercase/mixed-case ⇒ vẫn nhận (Sheets API trả FORMULA có thể khác case)
  assertEq(detectSumFunction('=sum(A1:A10)'), 'SUM',
    'ca8 · =sum(A1:A10) lowercase ⇒ SUM (regex insensitive)');
}

// ── (II) buildTotalFormula — 6 ca (xây đúng loại đã đọc) ────────────────
console.log('\n(II) buildTotalFormula — xây đúng loại từ fn đã đọc');
{
  // ca1 · SUM ⇒ =SUM(...)
  assertEq(
    buildTotalFormula('SUM', 'C', 4, 24),
    '=SUM(C4:C24)',
    'ca1 · SUM(C, 4→24) ⇒ =SUM(C4:C24) (Funds C3 nới)',
  );
  // ca2 · SUBTOTAL ⇒ =SUBTOTAL(9,...)
  assertEq(
    buildTotalFormula('SUBTOTAL', 'F', 4, 401),
    '=SUBTOTAL(9,F4:F401)',
    'ca2 · SUBTOTAL(F, 4→401) ⇒ =SUBTOTAL(9,F4:F401) (Ads Cost F1 nới)',
  );
  // ca3 · null ⇒ null (SKIP — không tự tạo công thức khi cell không có)
  assertEq(
    buildTotalFormula(null, 'C', 4, 24),
    null,
    'ca3 · fn=null (đọc =G3/C3 hoặc cell rỗng) ⇒ null (SKIP · 0 tự tạo · Founder quyết)',
  );
  // ca4 · SUBTOTAL cột hai ký tự (Project AB..AH)
  assertEq(
    buildTotalFormula('SUBTOTAL', 'AH', 4, 1001),
    '=SUBTOTAL(9,AH4:AH1001)',
    'ca4 · SUBTOTAL(AH, 4→1001) ⇒ =SUBTOTAL(9,AH4:AH1001) (Project cột tổng)',
  );
  // ca5 · SUM khác cột · khác range
  assertEq(
    buildTotalFormula('SUM', 'G', 4, 152),
    '=SUM(G4:G152)',
    'ca5 · SUM(G, 4→152) ⇒ =SUM(G4:G152) (Commission G3 khối A)',
  );
  // ca6 · dataStartRow khác 4 (nếu bản chuẩn về sau đổi)
  assertEq(
    buildTotalFormula('SUM', 'A', 2, 100),
    '=SUM(A2:A100)',
    'ca6 · SUM(A, 2→100) ⇒ =SUM(A2:A100) (chấp nhận dataStartRow linh hoạt)',
  );
}

// ── (III) INTEGRATION · vòng đọc→xây giữ đúng loại (ca gốc bàn giao α) ─
console.log('\n(III) round-trip: đọc từ sheet ⇒ xây lại · GIỮ ĐÚNG LOẠI');
{
  // Bản chuẩn 4 sheet, mỗi sheet đặc trưng loại tổng khác nhau:
  const cases = [
    { sheet: 'Funds C3', input: '=SUM(C4:C24)',                col: 'C',  newLast: 30,  expected: '=SUM(C4:C30)' },
    { sheet: 'Funds G3', input: '=SUM(G4:G24)',                col: 'G',  newLast: 30,  expected: '=SUM(G4:G30)' },
    { sheet: 'Ads Cost F1', input: '=SUBTOTAL(9,F$4:F$401)',   col: 'F',  newLast: 500, expected: '=SUBTOTAL(9,F4:F500)' },
    { sheet: 'Ads Cost L1', input: '=SUBTOTAL(9,L$4:L$401)',   col: 'L',  newLast: 500, expected: '=SUBTOTAL(9,L4:L500)' },
    { sheet: 'Project AB3', input: '=SUBTOTAL(9,AB$4:AB$1001)', col: 'AB', newLast: 1100, expected: '=SUBTOTAL(9,AB4:AB1100)' },
    { sheet: 'Commission E3', input: '=SUM(E4:E152)',           col: 'E',  newLast: 200, expected: '=SUM(E4:E200)' },
    // Rate hiệu dụng · SKIP
    { sheet: 'Funds F3 rate', input: '=G3/C3',                  col: 'F',  newLast: 30,  expected: null },
    { sheet: 'Commission F3 rate', input: '=G3/E3',             col: 'F',  newLast: 30,  expected: null },
  ];
  for (const c of cases) {
    const fn = detectSumFunction(c.input);
    const out = buildTotalFormula(fn, c.col, 4, c.newLast);
    assertEq(out, c.expected,
      `${c.sheet} · đọc "${c.input}" ⇒ nới thành ${c.expected == null ? 'null (SKIP)' : c.expected}`);
  }
}

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
