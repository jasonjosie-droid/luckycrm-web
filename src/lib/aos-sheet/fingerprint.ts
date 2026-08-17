// K7c-α · V3 lớp 1 · D107 · dấu vân tay workspace ở cấp SPREADSHEET.
//
// Vì sao `developerMetadata` cấp spreadsheet, KHÔNG phải ô ẩn / cột mới:
//   - D130 luật 7 + 10: không format lại sheet, không thêm cột. Sheet là của
//     Founder — LKCRM chỉ mượn để ghi số.
//   - `developerMetadata` là "nhãn ẩn" của Sheets API v4: vô hình với người
//     dùng, không chiếm ô, không đụng định dạng. Đọc-so bằng `.search`.
//
// Vì sao PHẢI đọc-so TRƯỚC mỗi lần ghi (không chỉ lúc dán link):
//   - Founder có thể *"Make a Copy"* file COPY sang folder khác của mình rồi
//     dán link mới nhưng vẫn cùng file gốc — dấu vân tay đi theo file, ngăn
//     hai workspace ghi vào cùng một file (D107 lớp 3 chặn ở DB, đây chặn ở SHEET).
//   - Founder có thể dán link Sheet AOS THẬT (do ProjectOS ghi) — file đó
//     CHƯA có dấu vân tay `lkcrm.workspaceId` ⇒ đọc-so trả `not-stamped`,
//     LKCRM DỪNG, không ghi (D131c luồng V4c).
//
// Namespace: `lkcrm.workspaceId` (giá trị = số workspaceId dạng chuỗi).
// KHÔNG dùng `projectOS` — đó là namespace của bên kia, trùng là tranh chấp
// nếu Jason về sau bàn giao ghi vào sheet thật (D136b).

import type { sheets_v4 } from 'googleapis';

export const WS_METADATA_KEY = 'lkcrm.workspaceId';

export type FingerprintReadResult =
  | { status: 'match'; workspaceId: number }
  | { status: 'mismatch'; workspaceId: number }
  | { status: 'not-stamped' };

// Đọc dấu vân tay hiện có trên spreadsheet. Không đóng dấu, không ghi.
export async function readFingerprint(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  expectedWorkspaceId: number,
): Promise<FingerprintReadResult> {
  const res = await sheets.spreadsheets.developerMetadata.search({
    spreadsheetId,
    requestBody: {
      dataFilters: [
        {
          developerMetadataLookup: {
            metadataKey: WS_METADATA_KEY,
            locationType: 'SPREADSHEET',
          },
        },
      ],
    },
  });
  const matches = res.data.matchedDeveloperMetadata ?? [];
  if (matches.length === 0) return { status: 'not-stamped' };
  const raw = matches[0]?.developerMetadata?.metadataValue;
  const found = raw != null ? Number(raw) : NaN;
  if (!Number.isFinite(found)) return { status: 'not-stamped' };
  if (found === expectedWorkspaceId) return { status: 'match', workspaceId: found };
  return { status: 'mismatch', workspaceId: found };
}

// Đóng dấu vân tay. Idempotent: nếu đã có key cùng workspaceId ⇒ no-op.
// Nếu có key khác giá trị ⇒ throw (không tự sửa dấu của workspace khác).
export async function stampFingerprint(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  workspaceId: number,
): Promise<void> {
  const current = await readFingerprint(sheets, spreadsheetId, workspaceId);
  if (current.status === 'match') return;
  if (current.status === 'mismatch') {
    throw new Error(
      `fingerprint-mismatch: sheet đã đóng dấu workspace ${current.workspaceId}, không phải ${workspaceId}`,
    );
  }
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          createDeveloperMetadata: {
            developerMetadata: {
              metadataKey: WS_METADATA_KEY,
              metadataValue: String(workspaceId),
              location: { spreadsheet: true },
              visibility: 'PROJECT',
            },
          },
        },
      ],
    },
  });
}

// Dấu hiệu ProjectOS đang dùng file này — quét NOTE của ô header của các sheet
// mà ProjectOS ghi (Ads Cost/Commission/Funds/Project) tìm chuỗi `projectOS`.
// Dùng ở V4c (dán link) để CẢNH BÁO MẠNH trước khi Founder xác nhận.
// KHÔNG chặn cứng — chỉ cảnh báo; quyết định vẫn là của Founder.
export async function detectProjectOsSignal(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
): Promise<{ hasSignal: boolean; sample: string | null }> {
  // Đọc note của một dải rộng ở đầu sheet — rẻ (1 request), không đọc dữ liệu.
  const res = await sheets.spreadsheets.get({
    spreadsheetId,
    ranges: ['Ads Cost!A1:L5', 'Commission!A1:I5', 'Funds!A1:K5', 'Project!A1:AI5'],
    fields: 'sheets(data(rowData(values(note))))',
  });
  const sheetsData = res.data.sheets ?? [];
  for (const sh of sheetsData) {
    for (const grid of sh.data ?? []) {
      for (const row of grid.rowData ?? []) {
        for (const cell of row.values ?? []) {
          const note = cell.note;
          if (note && /projectOS/i.test(note)) {
            return { hasSignal: true, sample: note.slice(0, 120) };
          }
        }
      }
    }
  }
  return { hasSignal: false, sample: null };
}
