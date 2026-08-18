// K7c-γ · V5 · D135g · D147 — ĐẢM BẢO DÒNG THÁNG `Funds!M:O` TRƯỚC KHI GHI
//
// Vì sao BẮT BUỘC (đo AffiliateOS.xlsx, không suy):
//   `Ads Cost!H4`/`I4` = IFERROR(INDEX(FILTER(Funds!$N$4:$N985,
//     MONTH(Funds!$M$4:$M985)=MONTH($B4), YEAR(...)=YEAR($B4)),1),"")
//   ⇒ cột rate của Ads Cost ĐỌC bảng tháng `M/N/O` của Funds. Tháng nào
//   không có dòng trong `Funds!M` ⇒ FILTER rỗng ⇒ H/I trống ⇒ J/K trống
//   ⇒ 🟥 L (Total) = 0 và L1 SUBTOTAL thiếu theo — không throw, không
//   warning, sheet vẫn xanh. D142 lần thứ tư: "quy đổi thất bại ⇒ 0".
//
// V5 làm 3 việc, KHÔNG hơn:
//   ① Đo `monthLastRow` của cột M RIÊNG — KHÔNG suy từ `dataLastRow` của
//      A:K (hai bảng độc lập về hàng). Cùng luật D138a áp riêng cho bảng
//      tháng.
//   ② Tháng chưa có ⇒ chèn dòng M (giá trị = serial mốc cuối tháng, đúng
//      kiểu bản chuẩn xlsx). Tháng đã có ⇒ SKIP (ô TRẠNG THÁI đã đúng ·
//      D132).
//   ③ `copyPaste` + `PASTE_FORMULA` từ dòng M liền trên cho N:O — công
//      thức dùng relative row, tự adjust. CẤM viết tay `SUMIFS`/`EOMONTH`
//      (D134: Rate/Total là CÔNG THỨC, LKCRM KHÔNG đụng · LUẬT MẸ bản 2
//      luôn drift).
//
// Ca biên tường minh:
//   - `monthLastRow < FUNDS_MONTH_DATA_START_ROW` (chưa có dòng nào) ⇒
//     0 công thức để chép ⇒ DỪNG + WARNING (cùng luật `expandTotalRanges`
//     của β · quyết định của Founder là quyết định của Founder). CẤM tự
//     dựng công thức từ đầu.
//   - N3/O3 là NHÃN Loại TK ('Invoice'/'Ngưỡng') — công thức con tham
//     chiếu `N$3`/`O$3` tuyệt đối. CẤM ghi đè R3.
//
// KHÔNG ĐỤNG: đường ghi A:K của α (writers/funds.ts) — hai vùng độc lập,
// V5 chỉ chạm M:O.

import type { sheets_v4 } from 'googleapis';
import { prisma } from '@/lib/db';
import type { WriteReport } from './writer';
import { filterSettledPayments } from './settled-payments.mjs';

// Cột M · N · O tuyệt đối theo bản chuẩn `AffiliateOS.xlsx` §10.1 (R2 header).
const FUNDS_MONTH_COL = 'M';
const FUNDS_RATE_INVOICE_COL_IDX_0BASED = 13; // N
const FUNDS_RATE_NGUONG_COL_IDX_0BASED = 15; // O + 1 (exclusive end)
// Nhãn Loại TK ở N3/O3, dòng tháng đầu ở R4.
const FUNDS_MONTH_DATA_START_ROW = 4;
// Quét tới đâu — 500 dòng phủ ~42 năm tháng-mốc, dư dả (bản chuẩn dùng ~5).
const FUNDS_MONTH_SCAN_LIMIT = 500;

// Serial của Google Sheets/Excel: 1899-12-30 là ngày 0. Mốc = ngày CUỐI
// của tháng, khớp bản chuẩn xlsx R4=46203 = 2026-08-31.
export function monthKeyToSheetSerial(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  // Ngày 0 của tháng (m+1) = ngày cuối tháng m (m là 1-based).
  const lastDayMs = Date.UTC(y, m, 0); // month index m = m-1+1 = m tính từ 0-index có nghĩa tháng tiếp
  const epochMs = Date.UTC(1899, 11, 30);
  return Math.round((lastDayMs - epochMs) / 86400000);
}

function serialToMonthYm(serial: number): string | null {
  const epochMs = Date.UTC(1899, 11, 30);
  const ms = epochMs + serial * 86400000;
  const d = new Date(ms);
  if (!Number.isFinite(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

// Đọc cột M từ M4 xuống → { existing set, monthLastRow }.
// 🟥 Đo RIÊNG — không mượn `dataLastRow` của A:K (§V5 landmine · D147b).
async function readMonthColumn(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
): Promise<{ existingMonthYms: Set<string>; monthLastRow: number }> {
  const range =
    `Funds!${FUNDS_MONTH_COL}${FUNDS_MONTH_DATA_START_ROW}:` +
    `${FUNDS_MONTH_COL}${FUNDS_MONTH_DATA_START_ROW + FUNDS_MONTH_SCAN_LIMIT - 1}`;
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range,
    valueRenderOption: 'UNFORMATTED_VALUE',
    dateTimeRenderOption: 'SERIAL_NUMBER',
  });
  const rows = (res.data.values ?? []) as unknown[][];
  const existing = new Set<string>();
  let last = 0;
  for (let i = 0; i < rows.length; i++) {
    const raw = rows[i]?.[0];
    if (raw == null || raw === '') continue;
    const serial = typeof raw === 'number' ? raw : Number(raw);
    if (!Number.isFinite(serial)) continue;
    const key = serialToMonthYm(serial);
    if (key) existing.add(key);
    last = FUNDS_MONTH_DATA_START_ROW + i;
  }
  return { existingMonthYms: existing, monthLastRow: last };
}

async function getFundsGid(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
): Promise<number> {
  const res = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: 'sheets(properties(sheetId,title))',
  });
  const s = (res.data.sheets ?? []).find((x) => x.properties?.title === 'Funds');
  const gid = s?.properties?.sheetId;
  if (gid == null) {
    throw new Error('ensure-funds-months: sheet "Funds" không tồn tại trong spreadsheet');
  }
  return gid;
}

// Đảm bảo mọi tháng trong `monthsNeeded` (YYYY-MM) có dòng trong Funds!M.
// Tháng đã có ⇒ SKIP. Tháng chưa có ⇒ append dòng M mới + PASTE_FORMULA
// N:O từ dòng M liền trên. Chưa có dòng nào ⇒ WARNING (cấm tự dựng).
export async function ensureFundsMonthRows(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  monthsNeeded: Set<string>,
  report: WriteReport,
): Promise<void> {
  if (monthsNeeded.size === 0) return;

  const { existingMonthYms, monthLastRow } = await readMonthColumn(sheets, spreadsheetId);

  const missing = Array.from(monthsNeeded).filter((m) => !existingMonthYms.has(m)).sort();
  if (missing.length === 0) return;

  // 🟥 Chưa có dòng M nào ⇒ 0 công thức N/O để chép ⇒ DỪNG + WARNING.
  // CẤM tự dựng công thức từ đầu (D134 · viết tay = bản 2 drift · LUẬT MẸ).
  if (monthLastRow < FUNDS_MONTH_DATA_START_ROW) {
    report.warnings.push(
      `Funds!M:O · V5 (D135g): cần chèn ${missing.length} dòng tháng ` +
        `[${missing.join(', ')}] nhưng bảng tháng đang RỖNG — không có công thức N/O ` +
        `để chép. Founder phải chèn tay dòng M+N+O đầu tiên (VD tháng nạp tiền đầu ` +
        `tiên) rồi chạy sync lại.`,
    );
    return;
  }

  const fundsGid = await getFundsGid(sheets, spreadsheetId);

  const firstNewRow = monthLastRow + 1;
  const lastNewRow = monthLastRow + missing.length;

  // ① Append giá trị serial vào cột M.
  await sheets.spreadsheets.values.batchUpdate({
    spreadsheetId,
    requestBody: {
      valueInputOption: 'USER_ENTERED',
      data: [
        {
          range: `Funds!${FUNDS_MONTH_COL}${firstNewRow}:${FUNDS_MONTH_COL}${lastNewRow}`,
          values: missing.map((m) => [monthKeyToSheetSerial(m)]),
        },
      ],
    },
  });

  // ② PASTE_FORMULA N:O từ dòng monthLastRow (nguồn) sang firstNewRow..lastNewRow.
  // Sheets API v4 copyPaste chấp nhận source 1 dòng dán vào N dòng (tự repeat).
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          copyPaste: {
            source: {
              sheetId: fundsGid,
              startRowIndex: monthLastRow - 1,
              endRowIndex: monthLastRow,
              startColumnIndex: FUNDS_RATE_INVOICE_COL_IDX_0BASED,
              endColumnIndex: FUNDS_RATE_NGUONG_COL_IDX_0BASED,
            },
            destination: {
              sheetId: fundsGid,
              startRowIndex: firstNewRow - 1,
              endRowIndex: lastNewRow,
              startColumnIndex: FUNDS_RATE_INVOICE_COL_IDX_0BASED,
              endColumnIndex: FUNDS_RATE_NGUONG_COL_IDX_0BASED,
            },
            pasteType: 'PASTE_FORMULA',
            pasteOrientation: 'NORMAL',
          },
        },
      ],
    },
  });

  report.rowsInserted += missing.length;
  report.cellsWritten += missing.length * 3; // M + N + O
  report.notes.push(
    `Funds!M:O · V5 (D135g): chèn ${missing.length} dòng tháng ` +
      `[${missing.join(', ')}] tại R${firstNewRow}→R${lastNewRow} · ` +
      `PASTE_FORMULA N:O từ R${monthLastRow}`,
  );
}

// Thu thập tháng (YYYY-MM) từ mọi settled tx của `AccountStatementPeriod`
// trong workspace — dùng cho composite handler AdsCost ensure trước ghi.
// Đọc riêng (không mượn state của adsCostHandler) để KHÔNG phải sửa
// writers/ads-cost.ts (β đã ship · prompt γ ngoại lệ CẤM chỉ cho funds.ts).
export async function collectMonthsFromAdsCostPeriods(
  workspaceId: number,
): Promise<Set<string>> {
  const periods = await prisma.accountStatementPeriod.findMany({
    where: { workspaceId },
    select: { transactions: true },
  });
  const months = new Set<string>();
  for (const p of periods) {
    const settled = filterSettledPayments(p.transactions);
    for (const tx of settled) {
      const date = String(tx.date ?? '').trim();
      const ym = date.slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) months.add(ym);
    }
  }
  return months;
}
