// K7c-β · V1 · HỢP ĐỒNG SHEET DẠNG DỮ LIỆU (D138a · D133b · §0.1e)
//
// Bốn writer của K7c ghi vào bốn sheet có BỐ CỤC HÀNG KHÁC NHAU và LOẠI CÔNG
// THỨC TỔNG KHÁC NHAU (§10.1 · §10.2 bản chuẩn AffiliateOS.xlsx). α đóng cứng
// mọi hằng số cho Funds (`FUNDS_HEADER_ROW=2` · `FUNDS_TOTAL_ROW=3` · v.v.);
// nếu β chép khuôn đó thành 4 bản riêng thì có 4 bản sẽ drift — và bàn giao α
// (writers/funds.ts:232-237 đóng cứng `=SUM`) là bằng chứng đầu tiên.
//
// V1 lật:
//   ① Bảng khai `SHEET_CONTRACTS` — mỗi sheet MỘT DÒNG. Thêm sheet ⇒ thêm một
//      entry (§0.1e · D133b). Bố cục hàng là DỮ LIỆU: chấp nhận cả
//      `totalRow < headerRow` (Ads Cost) và `totalRow > headerRow` (Funds/
//      Project/Commission) — cấm quy ước cứng thứ tự (MASTER 18/08 landmine).
//   ② Ba hàm chung ăn `SheetContract`:
//        `checkSheetHeader`      · V5b — kiểm HÌNH DẠNG trước khi ghi.
//        `measureSheetThresholds`· V5e — đo HAI ngưỡng D138a.
//        `expandTotalRanges`     · β mới — ĐỌC formula tổng hiện có (SUM |
//                                  SUBTOTAL(9,…)) rồi nới ĐÚNG LOẠI. Cell không
//                                  có formula ⇒ SKIP (0 tự tạo — quyết định của
//                                  Founder là quyết định của Founder).
//   ③ `checkFundsHeader` · `measureFundsThresholds` giữ nguyên chữ ký — trở
//      thành lời gọi thin-wrapper tới hàm chung với `SHEET_CONTRACTS.Funds`.
//      Guard α (o) đo TÊN + VỊ TRÍ, không đo thân — vẫn xanh; 0 đổi hành vi.
//
// Chuẩn hoá header (khớp `Code.gs normalizeHeader_:377`):
//   bỏ dấu · Đ→D · hạ chữ · gộp ký tự lạ, giữ `$`.

import type { sheets_v4 } from 'googleapis';
// K7c-β-FIX-1 · helper thuần cho phần CHỌN + XÂY công thức tổng (luật 8d).
// Test hành vi ở `tests/kt-k7c-beta-total-formula.test.mjs` chạy trên NGUỒN NÀY,
// không mock Sheets API.
import { detectSumFunction, buildTotalFormula } from './sheet-total-formula.mjs';

// ── Chuẩn hoá tên cột ────────────────────────────────────────────────────
export function normalizeHeader(v: string | null | undefined): string {
  return String(v ?? '')
    .replace(/[Đ]/g, 'D')
    .replace(/[đ]/g, 'd')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^a-z0-9$]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

// ── Kiểu bảng khai · một dòng một sheet ─────────────────────────────────
// Thêm sheet về sau = thêm MỘT entry vào `SHEET_CONTRACTS` (§0.1e).
//
// 🟥 `totalRow` có thể NHỎ HƠN `headerRow` (Ads Cost R1 < R3) hoặc LỚN HƠN
// (Funds/Project/Commission R3 > R2). Đây là dữ liệu đo được từ bản chuẩn
// (§10.1) — mã sinh không được giả định thứ tự.
export type SheetTotalCell = {
  cell: string;      // 'C3', 'F1', ...
  col: string;       // 'C', 'F' — để dựng range mới khi nới
};

export type SheetContract = {
  sheet: string;                                    // 'Funds' · 'Ads Cost' · ...
  headerRow: number;                                // hàng chứa tên cột
  totalRow: number;                                 // hàng chứa SUM/SUBTOTAL
  dataStartRow: number;                             // hàng đầu tiên của data
  headers: readonly string[];                       // tên cột A→ (order-preserving)
  writeCols0Idx: readonly number[];                 // cột LKCRM được ghi (0-based)
  formulaCols0Idx: readonly number[];               // cột CẤM chạm (công thức của sheet)
  formulaCheckCols: readonly string[];              // cột kiểm formula runway (letter)
  totalCells: readonly SheetTotalCell[];            // cell của hàng tổng cần đọc-nới
};

// ── Hợp đồng cho Funds — bản chuẩn AffiliateOS.xlsx (đo 18/08 · §10.1/§10.2) ─
// R2 header 11 cột A-K (nhật ký) + M-O bảng rate tháng.
// LKCRM ghi A · B · C · D · F · H · I · J · K. CẤM E (Phí) · G (TT VNĐ) — công
// thức của sheet (D138b · đảo D130 luật 15).
export const FUNDS_HEADER: readonly string[] = [
  'Ngày nạp',   // A
  'Loại TK',    // B
  'Quỹ Ads',    // C
  'Tiền Chuyển',// D
  'Phí',        // E · CÔNG THỨC =D-C
  'Rate',       // F
  'TT VNĐ',     // G · CÔNG THỨC =F*D
  'Trạng Thái', // H
  'Loại Tiền',  // I
  'Team Xài',   // J
  'Ghi Chú',    // K
] as const;

export const FUNDS_HEADER_ROW = 2;
export const FUNDS_TOTAL_ROW = 3;
export const FUNDS_DATA_START_ROW = 4;

export const FUNDS_WRITE_COLS_0IDX = [0, 1, 2, 3, 5, 7, 8, 9, 10] as const;
export const FUNDS_FORMULA_COLS_0IDX = [4, 6] as const;

// C3 · D3 · E3 · G3 — các cell hàng tổng cần nới khi thêm dòng.
// F3 = G3/C3 là công thức RATE, không phụ thuộc phạm vi ⇒ KHÔNG có ở đây.
const FUNDS_TOTAL_CELLS: readonly SheetTotalCell[] = [
  { cell: 'C3', col: 'C' },
  { cell: 'D3', col: 'D' },
  { cell: 'E3', col: 'E' },
  { cell: 'G3', col: 'G' },
];

// ── Hợp đồng cho `Project` — bản chuẩn 35 cột A-AI (đo 18/08 · V2 β) ─────
// R1 super-headers (Project Profile · Research · Affiliate Account · Ads Cost/
// Commission/P/L · System). R2 = HEADER thật. R3 = SUBTOTAL(9,X$4:X$1001) chỉ
// ở AB-AH (cột tổng của K7c-2, LKCRM KHÔNG chạm).
// LKCRM ghi B-AA (hồ sơ + affiliate) · AI (Người tạo TÊN) · A (STT skip-child
// theo D134e/D135e — cấm bê `renumberProjectStt_` của Code.gs · E22).
// CẤM chạm AB-AH (cột tổng K7c-2).
export const PROJECT_HEADER: readonly string[] = [
  'STT',            // A
  'Ngày Search',    // B
  'Mã dự án',       // C · khoá upsert
  'Tên dự án',      // D
  'Website',        // E
  'Giai đoạn',      // F
  'Ngày chạy',      // G
  'Ngày dừng',      // H
  'Ngách Lớn',      // I
  'Ngách Nhỏ',      // J
  'Traffic',        // K
  'Hoa hồng',       // L
  'Loại hoa hồng',  // M
  'Thời gian Pay',  // N
  'Min Pay',        // O
  'PPC Status',     // P
  'Network',        // Q
  'Tiêu chí',       // R
  'Email Support',  // S
  'Đánh giá',       // T
  'Email đăng ký',  // U · Affiliate Account block
  'Password',       // V · GHI BẢN RÕ (D108a Jason chốt)
  'Người KYC',      // W · unique toàn sheet
  'Link Ref',       // X
  'Loại Ví',        // Y
  'Địa chỉ Ví',     // Z · unique toàn sheet
  'Ngày đăng ký',   // AA
  'Chi tiêu Ads',   // AB · K7c-2 SUBTOTAL, CẤM ghi
  'Pay thực tế',    // AC · K7c-2 SUBTOTAL, CẤM ghi
  '',               // AD · phần merged của AC (empty header)
  'Commission',     // AE · K7c-2 SUBTOTAL, CẤM ghi
  '',               // AF · phần merged của AE
  'Lãi/Lỗ',         // AG · K7c-2 SUBTOTAL, CẤM ghi
  '',               // AH · phần merged của AG
  'Người tạo',      // AI · System block · TÊN không email (D135b)
] as const;

// ── Hợp đồng cho `Commission` khối A — bản chuẩn 9 cột A-I (đo 18/08 · V3) ─
// R1 super-header "THEO DÕI HOA HỒNG DỰ ÁN". R2 headers. R3 SUM(E4:E152) +
// F3=G3/E3. Cột G Comm (vnđ) = E×F CÔNG THỨC — D138c CẤM ghi.
// Khối B (K-P), C (R-X), D (Z-AD), E (AF-AI) thuộc K7c-2, KHÔNG cook ở β.
export const COMMISSION_A_HEADER: readonly string[] = [
  'Stt',           // A
  'Ngày nhận',     // B
  'Mã dự án',      // C · offerCode (SCI ≠ SCI_02 · D137b)
  'Tên Dự Án',     // D
  'Comm ($)',      // E
  'Rate bán',      // F
  'Comm (vnđ)',    // G · CÔNG THỨC =E×F, D138c CẤM
  'Ngày bán',      // H
  'Ghi Chú',       // I
] as const;

// ── Hợp đồng cho `Ads Cost` — bản chuẩn 12 cột A-L (đo 18/08 · V4) ──────
// 🟥 HÀNG TỔNG R1 NẰM TRÊN HEADER R3 — landmine MASTER đo 18/08 (§10.1 bản
// chuẩn). SheetContract chấp nhận cả `totalRow < headerRow`.
// R2 super-headers (Tiền · Rate · Total Ads VNĐ). R3 headers thật:
//   STT · Ngày nhập · Mã dự án · Tên dự án · Loại TK · Pay · Bonus |
//   Rate·Invoice · Rate·Ngưỡng · Total·Invoice · Total·Ngưỡng · Total
// LKCRM ghi A-G (STT · Ngày nhập · Mã · Tên · Loại TK · Pay · Bonus).
// CẤM chạm H-L (công thức của sheet).
export const ADS_COST_HEADER: readonly string[] = [
  'STT',           // A
  'Ngày nhập',     // B
  'Mã dự án',      // C
  'Tên dự án',     // D
  'Loại TK',       // E
  'Pay',           // F
  'Bonus',         // G · CHỈ ghi khi Loại TK = Ngưỡng · D140e
  'Invoice',       // H · Rate·Invoice — CÔNG THỨC, CẤM
  'Ngưỡng',        // I · Rate·Ngưỡng — CÔNG THỨC, CẤM
  'Invoice',       // J · Total·Invoice — CÔNG THỨC, CẤM
  'Ngưỡng',        // K · Total·Ngưỡng — CÔNG THỨC, CẤM
  'Total',         // L · CÔNG THỨC =J+K, CẤM
] as const;

// Bảng khai — thêm sheet về sau = thêm MỘT entry ở đây (§0.1e · D133b).
// Bố cục hàng là DỮ LIỆU: chấp nhận totalRow < hoặc > headerRow.
export const SHEET_CONTRACTS = {
  Funds: {
    sheet: 'Funds',
    headerRow: FUNDS_HEADER_ROW,     // 2
    totalRow: FUNDS_TOTAL_ROW,       // 3 — SAU header (Funds/Project/Commission)
    dataStartRow: FUNDS_DATA_START_ROW,
    headers: FUNDS_HEADER,
    writeCols0Idx: FUNDS_WRITE_COLS_0IDX,
    formulaCols0Idx: FUNDS_FORMULA_COLS_0IDX,
    formulaCheckCols: ['E', 'G'] as const,
    totalCells: FUNDS_TOTAL_CELLS,
  },
  Project: {
    sheet: 'Project',
    headerRow: 2,
    totalRow: 3,                     // SUBTOTAL của AB-AH ở R3, sau header
    dataStartRow: 4,
    headers: PROJECT_HEADER,
    // LKCRM ghi: B-AA (col 1-26) + AI (col 34). CẤM: A (STT auto), AB-AH (K7c-2).
    writeCols0Idx: [
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14,
      15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
      34,
    ] as const,
    // Cột CẤM chạm ngoài STT: AB-AH (K7c-2 SUBTOTAL — 27..33)
    formulaCols0Idx: [27, 28, 29, 30, 31, 32, 33] as const,
    // Cột kiểm formula runway: cột tổng AB..AH đã SUBTOTAL tới R1001, dùng để đo
    // ngưỡng cho lần chèn kế. STT (A) cũng có formula skip-child nhưng đo riêng.
    formulaCheckCols: ['AB', 'AC', 'AD', 'AE', 'AF', 'AG', 'AH'] as const,
    // Total cells ở R3 — SUBTOTAL(9,AB$4:AB$1001) v.v.
    totalCells: [
      { cell: 'AB3', col: 'AB' },
      { cell: 'AC3', col: 'AC' },
      { cell: 'AD3', col: 'AD' },
      { cell: 'AE3', col: 'AE' },
      { cell: 'AF3', col: 'AF' },
      { cell: 'AG3', col: 'AG' },
      { cell: 'AH3', col: 'AH' },
    ] as const,
  },
  CommissionA: {
    sheet: 'Commission',
    headerRow: 2,
    totalRow: 3,                     // SUM(E4:E152) · F3=G3/E3
    dataStartRow: 4,
    headers: COMMISSION_A_HEADER,
    // LKCRM ghi khối A: A · B · C · D · E · F · H · I. CẤM: G (Comm vnđ = E×F).
    writeCols0Idx: [0, 1, 2, 3, 4, 5, 7, 8] as const,
    formulaCols0Idx: [6] as const,   // G · Comm (vnđ)
    formulaCheckCols: ['G'] as const,
    totalCells: [
      { cell: 'E3', col: 'E' },      // SUM Comm ($)
      { cell: 'G3', col: 'G' },      // SUM Comm (vnđ)
      // F3 = G3/E3 KHÔNG nới (rate hiệu dụng, không phụ thuộc phạm vi).
    ] as const,
  },
  AdsCost: {
    sheet: 'Ads Cost',
    headerRow: 3,                    // 🟥 R2 super-header · R3 mới là header thật
    totalRow: 1,                     // 🟥 R1 SUBTOTAL — TRÊN header (landmine!)
    dataStartRow: 4,
    headers: ADS_COST_HEADER,
    // LKCRM ghi A-G (0..6). CẤM: H-L (7..11) — công thức của sheet.
    writeCols0Idx: [0, 1, 2, 3, 4, 5, 6] as const,
    formulaCols0Idx: [7, 8, 9, 10, 11] as const,
    formulaCheckCols: ['H', 'I', 'J', 'K', 'L'] as const,
    totalCells: [
      { cell: 'F1', col: 'F' },      // SUBTOTAL(9,F$4:F$401) — Σ Pay
      { cell: 'G1', col: 'G' },      // SUBTOTAL(9,G$4:G$401) — Σ Bonus
      { cell: 'J1', col: 'J' },      // SUBTOTAL(9,J$4:J$401) — Σ Total·Invoice
      { cell: 'K1', col: 'K' },      // SUBTOTAL(9,K$4:K$401) — Σ Total·Ngưỡng
      { cell: 'L1', col: 'L' },      // SUBTOTAL(9,L$4:L$401) — Σ Total
    ] as const,
  },
} as const satisfies Record<string, SheetContract>;

// ── Kiểu kết quả ─────────────────────────────────────────────────────────
export type HeaderCheckResult =
  | { ok: true; headerRow: number; colIndex: Record<string, number> }
  | { ok: false; error: string; missing: string[]; found: string[] };

export type ThresholdReport = {
  formulaLastRow: number;      // dòng cuối cùng có công thức ở cột dẫn xuất
  totalRangeLastRow: number;   // R cuối của SUM/SUBTOTAL range
  dataLastRow: number;         // dòng dữ liệu cuối cùng (theo cột khoá — col A)
  formulaRunway: number;       // formulaLastRow - dataLastRow (0 = hết ngay)
  totalRunway: number;         // totalRangeLastRow - dataLastRow
};

// ── HÀM CHUNG: kiểm header khớp hợp đồng (V5b · D129c) ──────────────────
// Lệch ⇒ trả `ok:false` với TÊN cột lệch (không phải "failed").
export async function checkSheetHeader(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  contract: SheetContract,
): Promise<HeaderCheckResult> {
  const lastCol = colLetterFromIndex(contract.headers.length - 1);
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `${contract.sheet}!A${contract.headerRow}:${lastCol}${contract.headerRow}`,
    valueRenderOption: 'FORMATTED_VALUE',
  });
  const row = (res.data.values?.[0] ?? []) as string[];
  const foundNorm = row.map((v) => normalizeHeader(v));
  const missing: string[] = [];
  const colIndex: Record<string, number> = {};
  for (let i = 0; i < contract.headers.length; i++) {
    const raw = contract.headers[i];
    // Merged-cell spillover: entries rỗng trong hợp đồng (VD `Project` AD/AF/AH
    // là phần merged của AC/AE/AG) không cần verify header — Google Sheets đọc
    // cell merged trả '' ở các vị trí spillover, không mang thông tin.
    if (raw === '') continue;
    const expected = normalizeHeader(raw);
    const at = foundNorm.indexOf(expected);
    if (at < 0) missing.push(raw);
    else colIndex[raw] = at;
  }
  if (missing.length > 0) {
    return {
      ok: false,
      error: `${contract.sheet} header lệch: thiếu cột [${missing.join(', ')}] (đọc được: [${row.join(' | ')}])`,
      missing,
      found: row,
    };
  }
  return { ok: true, headerRow: contract.headerRow, colIndex };
}

// ── HÀM CHUNG: đo HAI ngưỡng gãy âm thầm (V5e · D138a) ──────────────────
//
// Ngưỡng 1 · CÔNG THỨC phủ tới đâu: đọc formula của các cột `formulaCheckCols`
// từ `dataStartRow` xuống 1000. Chèn dòng vượt ngưỡng ⇒ ô dẫn xuất TRỐNG.
//
// Ngưỡng 2 · HÀNG TỔNG cộng tới đâu: đọc formula của mỗi `totalCells[i].cell`,
// bắt SUM(X4:X$24) hoặc SUBTOTAL(9,X4:X$24), lấy R cuối. Chèn dòng vượt ngưỡng
// ⇒ hàng tổng BỎ SÓT dòng mới (tổng SAI mà mọi ô con đều đúng).
//
// `dataLastRow` đo theo cột A (khoá dòng — cột đầu của hợp đồng): non-empty
// ⇒ dòng có dữ liệu.
export async function measureSheetThresholds(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  contract: SheetContract,
): Promise<ThresholdReport> {
  const sheetName = contract.sheet;
  const totalCellRanges = contract.totalCells.map((tc) => `${sheetName}!${tc.cell}`);
  const formulaRanges = contract.formulaCheckCols.map(
    (col) => `${sheetName}!${col}${contract.dataStartRow}:${col}1000`,
  );
  const dataRange = `${sheetName}!A${contract.dataStartRow}:A1000`;

  const [meta, values] = await Promise.all([
    sheets.spreadsheets.get({
      spreadsheetId,
      ranges: [...totalCellRanges, ...formulaRanges],
      fields: 'sheets(data(rowData(values(userEnteredValue/formulaValue,formattedValue))))',
    }),
    sheets.spreadsheets.values.get({
      spreadsheetId,
      range: dataRange,
      valueRenderOption: 'FORMATTED_VALUE',
    }),
  ]);
  const grids = meta.data.sheets?.[0]?.data ?? [];
  // grids[0..N-1] = totalCells · grids[N..M-1] = formulaCheckCols
  const nTotal = contract.totalCells.length;

  // Ngưỡng 2 — bắt R cuối của SUM/SUBTOTAL range trong từng total cell.
  let totalRangeLastRow = 0;
  for (let i = 0; i < nTotal; i++) {
    const cell = grids[i]?.rowData?.[0]?.values?.[0];
    const f = cell?.userEnteredValue?.formulaValue;
    if (!f) continue;
    const end = extractSumOrSubtotalEndRow(f);
    if (end != null && end > totalRangeLastRow) totalRangeLastRow = end;
  }

  // Ngưỡng 1 — dòng cuối cùng có công thức ở bất kỳ formulaCheckCol nào.
  let formulaLastRow = 0;
  for (let i = 0; i < contract.formulaCheckCols.length; i++) {
    const rows = grids[nTotal + i]?.rowData ?? [];
    for (let j = 0; j < rows.length; j++) {
      const cell = rows[j]?.values?.[0];
      if (cell?.userEnteredValue?.formulaValue) {
        const r = contract.dataStartRow + j;
        if (r > formulaLastRow) formulaLastRow = r;
      }
    }
  }

  const aRows = (values.data.values ?? []) as string[][];
  let dataLastRow = contract.headerRow; // fallback = header row (chưa có data)
  for (let i = 0; i < aRows.length; i++) {
    const v = String(aRows[i]?.[0] ?? '').trim();
    if (v) dataLastRow = contract.dataStartRow + i;
  }

  return {
    formulaLastRow,
    totalRangeLastRow,
    dataLastRow,
    formulaRunway: Math.max(formulaLastRow - dataLastRow, 0),
    totalRunway: Math.max(totalRangeLastRow - dataLastRow, 0),
  };
}

// ── HÀM CHUNG: NỚI HÀNG TỔNG · ĐỌC LOẠI TỪ SHEET (V1 · β mới) ───────────
//
// 🟥 CẤM đóng cứng chuỗi công thức tổng. Với mỗi `totalCells[i]`, đọc formula
// hiện có, bắt fn (`SUM` hoặc `SUBTOTAL(9,…)`), viết lại toàn công thức với
// ĐÚNG fn và range mới `${col}${dataStartRow}:${col}${newLastRow}`.
//
// Cell KHÔNG có formula ⇒ SKIP (0 tự tạo — nếu Founder cố ý xoá công thức của
// mình, ta không đè lại). Cell có formula NHƯNG không phải SUM/SUBTOTAL
// (VD F3=G3/C3 nếu ai đó nhét cell rate vào totalCells) ⇒ cũng SKIP + WARNING.
//
// Trả về Schema$ValueRange[] cho writer apply qua values.batchUpdate với
// valueInputOption='USER_ENTERED'.
export async function expandTotalRanges(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  contract: SheetContract,
  newLastRow: number,
): Promise<{ updates: sheets_v4.Schema$ValueRange[]; warnings: string[] }> {
  const sheetName = contract.sheet;
  const cellRanges = contract.totalCells.map((tc) => `${sheetName}!${tc.cell}`);
  if (cellRanges.length === 0) return { updates: [], warnings: [] };

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    ranges: cellRanges,
    fields: 'sheets(data(rowData(values(userEnteredValue/formulaValue))))',
  });
  const grids = meta.data.sheets?.[0]?.data ?? [];

  const updates: sheets_v4.Schema$ValueRange[] = [];
  const warnings: string[] = [];

  for (let i = 0; i < contract.totalCells.length; i++) {
    const tc = contract.totalCells[i];
    const existingFormula = grids[i]?.rowData?.[0]?.values?.[0]?.userEnteredValue?.formulaValue;
    if (!existingFormula) {
      warnings.push(
        `${sheetName}!${tc.cell}: 0 công thức tổng — SKIP (không tự tạo)`,
      );
      continue;
    }
    const fn = detectSumFunction(existingFormula);
    const newFormula = buildTotalFormula(fn, tc.col, contract.dataStartRow, newLastRow);
    if (newFormula == null) {
      warnings.push(
        `${sheetName}!${tc.cell}: công thức "${existingFormula.slice(0, 60)}" không phải SUM/SUBTOTAL — SKIP`,
      );
      continue;
    }
    updates.push({
      range: `${sheetName}!${tc.cell}`,
      values: [[newFormula]],
    });
  }

  return { updates, warnings };
}

// ── Wrappers giữ chữ ký cũ · guard α (o) đo TÊN + VỊ TRÍ vẫn xanh ────────
// Nếu α về sau di dời qua slug khác thì call-site chỉ cần thay tên hàm chung.

export async function checkFundsHeader(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
): Promise<HeaderCheckResult> {
  return checkSheetHeader(sheets, spreadsheetId, SHEET_CONTRACTS.Funds);
}

export async function measureFundsThresholds(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
): Promise<ThresholdReport> {
  return measureSheetThresholds(sheets, spreadsheetId, SHEET_CONTRACTS.Funds);
}

// ── Helpers nội bộ ───────────────────────────────────────────────────────

// Bắt SUM(X4:X24) hoặc SUBTOTAL(9,X4:X$24) — trả R cuối; không match ⇒ null.
function extractSumOrSubtotalEndRow(formula: string): number | null {
  const m = formula.match(
    /(?:SUM|SUBTOTAL)\s*\(\s*(?:9\s*,\s*)?[A-Z]+\d+\s*:\s*[A-Z]+\$?(\d+)/i,
  );
  if (!m) return null;
  const r = parseInt(m[1], 10);
  return Number.isFinite(r) ? r : null;
}

// `detectSumFunction` di dời sang `sheet-total-formula.mjs` (K7c-β-FIX-1 · luật
// 8d · test hành vi ở kt-k7c-beta-total-formula.test.mjs). Re-export để guard α
// (o) nếu có nhắc, và mọi call-site cũ vẫn hoạt động.
export { detectSumFunction, buildTotalFormula } from './sheet-total-formula.mjs';

// A→'A' · Z→'Z' · AA→'AA' · AI→'AI' — hỗ trợ tới cột AZ (Project 35 cột · AI).
function colLetterFromIndex(idx: number): string {
  if (idx < 0) return 'A';
  let n = idx;
  let s = '';
  while (n >= 0) {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}
