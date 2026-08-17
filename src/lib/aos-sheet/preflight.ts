// K7c-α · V5b + V5e · D129c + D138a
//
// PREFLIGHT — kiểm trước khi ghi. Ba vế của cùng bước:
//   (1) đúng FILE  → dấu vân tay (fingerprint.ts)
//   (2) đúng HÌNH  → V5b: kiểm header sheet đích khớp hợp đồng
//   (3) đủ CHỖ    → V5e: kiểm HAI ngưỡng đóng cứng (công thức + hàng tổng)
//
// Vượt ngưỡng ⇒ ghi âm thầm hỏng (dòng dẫn xuất TRỐNG / hàng tổng bỏ SÓT).
// Luật: sắp vượt ⇒ mở rộng cả hai; không mở rộng được ⇒ DỪNG + báo rõ.
//
// Chuẩn hoá header (khớp Code.gs `normalizeHeader_:377`):
//   bỏ dấu · Đ→D · hạ chữ · gộp ký tự lạ, giữ `$`.

import type { sheets_v4 } from 'googleapis';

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

// ── HỢP ĐỒNG HEADER cho `Funds` (α scope) ────────────────────────────────
// Bản chuẩn AffiliateOS.xlsx (đo tại HEAD 18/08 · scripts/read-aos-xlsx.mjs):
//   Sheet "Funds" R2 header 11 cột (A-K nhật ký) + M-O bảng rate tháng.
//   LKCRM ghi cột A · B · C · D · F · H · I · J · K.
//   CẤM ghi E (Phí) · G (TT VNĐ) — công thức của sheet (D138b).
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

export const FUNDS_HEADER_ROW = 2;             // R2 là header thật
export const FUNDS_TOTAL_ROW = 3;              // R3 là hàng SUBTOTAL/SUM
export const FUNDS_DATA_START_ROW = 4;         // R4 trở đi là dữ liệu

// Cột LKCRM PHÉP ghi cho Funds (0-based index — khớp header trên).
export const FUNDS_WRITE_COLS_0IDX = [0, 1, 2, 3, 5, 7, 8, 9, 10] as const;
// Cột CẤM chạm — công thức của sheet (D138b).
export const FUNDS_FORMULA_COLS_0IDX = [4, 6] as const;

export type HeaderCheckResult =
  | { ok: true; headerRow: number; colIndex: Record<string, number> }
  | { ok: false; error: string; missing: string[]; found: string[] };

// V5b · Đọc hàng header của sheet đích, so hợp đồng.
// Lệch ⇒ trả `ok:false` với TÊN cột lệch (không phải "failed").
export async function checkFundsHeader(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
): Promise<HeaderCheckResult> {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `Funds!A${FUNDS_HEADER_ROW}:K${FUNDS_HEADER_ROW}`,
    valueRenderOption: 'FORMATTED_VALUE',
  });
  const row = (res.data.values?.[0] ?? []) as string[];
  const foundNorm = row.map((v) => normalizeHeader(v));
  const missing: string[] = [];
  const colIndex: Record<string, number> = {};
  for (let i = 0; i < FUNDS_HEADER.length; i++) {
    const expected = normalizeHeader(FUNDS_HEADER[i]);
    const at = foundNorm.indexOf(expected);
    if (at < 0) missing.push(FUNDS_HEADER[i]);
    else colIndex[FUNDS_HEADER[i]] = at;
  }
  if (missing.length > 0) {
    return {
      ok: false,
      error: `Funds header lệch: thiếu cột [${missing.join(', ')}] (đọc được: [${row.join(' | ')}])`,
      missing,
      found: row,
    };
  }
  return { ok: true, headerRow: FUNDS_HEADER_ROW, colIndex };
}

// ── V5e · HAI NGƯỠNG ĐÓNG CỨNG (D138a · số đo ở PROJECTOS_MAPPING §10.2) ──
//
// Ngưỡng 1: CÔNG THỨC phủ tới đâu.
//   Funds E·G ở bản chuẩn phủ tới R15. Bản chuẩn có 12 dòng data (R4-R15),
//   nghĩa là runway = 0. Chèn dòng R16 mà không copy công thức ⇒ Phí/TT VNĐ
//   TRỐNG âm thầm.
//
// Ngưỡng 2: HÀNG TỔNG cộng tới đâu.
//   Funds SUM tới R24. Chèn dòng R25 mà không nới phạm vi SUM ⇒ dòng mới
//   không được cộng vào tổng — tổng SAI mà mọi ô con đều đúng.
//
// Với α, không auto-nới (đó là γ). α phát hiện & DỪNG + báo đúng.

export type ThresholdReport = {
  formulaLastRow: number;      // dòng cuối cùng có công thức ở cột dẫn xuất
  totalRangeLastRow: number;   // R cuối của SUM/SUBTOTAL range
  dataLastRow: number;         // dòng dữ liệu cuối cùng (có `Ngày nạp` non-empty)
  formulaRunway: number;       // formulaLastRow - dataLastRow (0 = hết ngay)
  totalRunway: number;         // totalRangeLastRow - dataLastRow
};

export async function measureFundsThresholds(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
): Promise<ThresholdReport> {
  // Đọc formula của cột E (Phí) + G (TT VNĐ) + hàng tổng ở R3.
  // Đọc CẢ giá trị display của cột A (Ngày nạp) tới R1000 để tìm data last row.
  const [meta, values] = await Promise.all([
    sheets.spreadsheets.get({
      spreadsheetId,
      ranges: ['Funds!C3:G3', 'Funds!E4:E1000', 'Funds!G4:G1000'],
      fields: 'sheets(data(rowData(values(userEnteredValue/formulaValue,formattedValue))))',
    }),
    sheets.spreadsheets.values.get({
      spreadsheetId,
      range: 'Funds!A4:A1000',
      valueRenderOption: 'FORMATTED_VALUE',
    }),
  ]);
  const grids = meta.data.sheets?.[0]?.data ?? [];
  // grids[0] = row 3 C:G (tìm SUM range) · grids[1] = E4:E1000 (formula runway of E) · grids[2] = G4:G1000
  const totalRow3 = grids[0]?.rowData?.[0]?.values ?? [];
  let totalRangeLastRow = 0;
  for (const cell of totalRow3) {
    const f = cell.userEnteredValue?.formulaValue;
    if (!f) continue;
    // Bắt SUM(X4:X24) hoặc SUBTOTAL(9,X4:X24) — lấy row cuối.
    const m = f.match(/(?:SUM|SUBTOTAL)\s*\((?:\s*9\s*,\s*)?[A-Z]+\d+\s*:\s*[A-Z]+\$?(\d+)/i);
    if (m) {
      const r = parseInt(m[1], 10);
      if (Number.isFinite(r) && r > totalRangeLastRow) totalRangeLastRow = r;
    }
  }
  // Formula runway = dòng cuối cùng có công thức ở E hoặc G.
  function lastFormulaRow(gridIdx: number, startRow: number): number {
    const rows = grids[gridIdx]?.rowData ?? [];
    let last = 0;
    for (let i = 0; i < rows.length; i++) {
      const cell = rows[i]?.values?.[0];
      if (cell?.userEnteredValue?.formulaValue) last = startRow + i;
    }
    return last;
  }
  const eLast = lastFormulaRow(1, 4);
  const gLast = lastFormulaRow(2, 4);
  const formulaLastRow = Math.max(eLast, gLast);
  // Data last row: cột A (Ngày nạp) — non-empty ⇒ dòng có dữ liệu.
  const aRows = (values.data.values ?? []) as string[][];
  let dataLastRow = FUNDS_HEADER_ROW; // fallback = header row (chưa có data)
  for (let i = 0; i < aRows.length; i++) {
    const v = String(aRows[i]?.[0] ?? '').trim();
    if (v) dataLastRow = FUNDS_DATA_START_ROW + i;
  }
  return {
    formulaLastRow,
    totalRangeLastRow,
    dataLastRow,
    formulaRunway: Math.max(formulaLastRow - dataLastRow, 0),
    totalRunway: Math.max(totalRangeLastRow - dataLastRow, 0),
  };
}
