// K7c-β-FIX-1 · HELPER THUẦN cho phần CHỌN LOẠI + XÂY công thức tổng
// (§0.2 luật 8d · MASTER T6 · FIX-1).
//
// Vì sao TÁCH `.mjs` sidecar:
//   `expandTotalRanges` ở `preflight.ts` là hàm I/O (đọc Google Sheets API).
//   Test hành vi "đọc SUBTOTAL ⇒ ra SUBTOTAL · đọc SUM ⇒ ra SUM · =G3/C3 ⇒
//   SKIP · không formula ⇒ SKIP" phải chạy TRÊN LOGIC THUẦN, không đi qua API
//   mock. Luật 8d: helper thuần (0 I/O, 0 Prisma) mà cần test hành vi ⇒ .mjs
//   + .d.mts, TS lẫn test cùng import MỘT nguồn (khuôn: `analytics/pick-prev.mjs`,
//   `treasury/fund-kpi-vnd.mjs`, `cockpit/formulas.mjs`).
//
// Luật 8e: `.mjs` CẤM trùng tên gốc với `.ts` cùng thư mục. Tên
// `sheet-total-formula` đã kiểm — 0 file `.ts` cùng tên trong `aos-sheet/`
// (`ls src/lib/aos-sheet/*.ts` ⇒ auth · fingerprint · preflight · writer ·
// settled-payments · 0 sheet-total-formula.ts).
//
// LKCRM đã TẮT `output:'standalone'` trong `next.config.mjs` từ 06/08 nên
// landmine `feedback_nextjs_standalone_sibling_mjs` KHÔNG áp cho LKCRM (LPP thì
// vẫn còn — kiểm trước khi bê khuôn này sang LPP).

/**
 * Bắt tên fn của công thức tổng đang đọc từ sheet.
 *
 * SUBTOTAL chỉ nhận nếu arg đầu = 9 (SUBTOTAL(9,…) = SUM ignore hidden).
 * SUBTOTAL(1,…) là AVG, (2,…) là COUNT — KHÔNG phải "loại tổng" ta muốn nới.
 *
 * Trả:
 *   'SUM'      — nếu công thức là `=SUM(...)` hoặc `SUM(...)`
 *   'SUBTOTAL' — nếu là `=SUBTOTAL(9,...)` hoặc `SUBTOTAL(9,...)`
 *   null       — mọi trường hợp khác (VD `=G3/C3` rate hiệu dụng, `=A1*B1`,
 *                công thức trống '', … · caller SKIP không tự tạo)
 */
export function detectSumFunction(formula) {
  if (typeof formula !== 'string' || formula.length === 0) return null;
  const cleaned = formula.trim().replace(/^=/, '');
  if (/^SUBTOTAL\s*\(\s*9\s*,/i.test(cleaned)) return 'SUBTOTAL';
  if (/^SUM\s*\(/i.test(cleaned)) return 'SUM';
  return null;
}

/**
 * Xây công thức tổng mới với ĐÚNG LOẠI đã đọc.
 *
 * 🟥 CẤM đóng cứng 1 loại — hàm nhận `fn` là kết quả của `detectSumFunction`.
 * `fn = null` (SKIP case: không phải SUM/SUBTOTAL, hoặc cell trống) ⇒ trả null,
 * caller CẤM tự tạo công thức (đó là quyết định của Founder khi họ xoá công
 * thức của mình).
 *
 * Args:
 *   fn:           'SUM' | 'SUBTOTAL' | null
 *   col:          'C', 'AB', ... (letter cột)
 *   dataStartRow: 4 (thường), 2, ... (bản chuẩn)
 *   newLastRow:   dòng cuối cần cộng
 *
 * Trả:
 *   `=SUM(<col><start>:<col><end>)`           nếu fn='SUM'
 *   `=SUBTOTAL(9,<col><start>:<col><end>)`    nếu fn='SUBTOTAL'
 *   null                                       nếu fn=null (SKIP)
 */
export function buildTotalFormula(fn, col, dataStartRow, newLastRow) {
  if (fn == null) return null;
  const range = `${col}${dataStartRow}:${col}${newLastRow}`;
  if (fn === 'SUBTOTAL') return `=SUBTOTAL(9,${range})`;
  if (fn === 'SUM') return `=SUM(${range})`;
  return null;
}
