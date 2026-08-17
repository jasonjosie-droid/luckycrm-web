// K7c-α · V1 · D106 · D107 · D128a
//
// MỘT NHÀ MÁY XÁC THỰC HAI CLIENT — least privilege.
//   scope = 'read'  → https://www.googleapis.com/auth/spreadsheets.readonly
//   scope = 'write' → https://www.googleapis.com/auth/spreadsheets
//
// Vì sao tách: nới scope tại chỗ là cho service account quyền ghi trên MỌI
// sheet đã share, kể cả đường import hoa hồng vốn chỉ cần đọc. Đường ghi K7c
// (tab 5) yêu cầu 'write' tường minh; consumer cũ (sheets-sync.ts) mặc định 'read'.
//
// Khoá JSON:
//   - CẤM giá trị mặc định trong code (D104 · D108a · bài học seed-password).
//   - Thiếu env ⇒ throw lỗi RÕ RÀNG, không im lặng fallback.
//   - CẤM log nội dung khoá.

import { google, type sheets_v4 } from 'googleapis';

export type SheetsScope = 'read' | 'write';

const SCOPE_URL: Record<SheetsScope, string> = {
  read: 'https://www.googleapis.com/auth/spreadsheets.readonly',
  write: 'https://www.googleapis.com/auth/spreadsheets',
};

export function getSheetsClient(scope: SheetsScope = 'read'): sheets_v4.Sheets {
  const saJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (saJson) {
    let creds: Record<string, unknown>;
    try {
      creds = JSON.parse(saJson);
    } catch (err) {
      throw new Error('bad-service-account-json: ' + (err as Error).message);
    }
    const auth = new google.auth.GoogleAuth({
      credentials: creds,
      scopes: [SCOPE_URL[scope]],
    });
    return google.sheets({ version: 'v4', auth });
  }
  if (scope === 'write') {
    // API key fallback chỉ có 'read' cho public sheets — không phục vụ được ghi.
    throw new Error('no-sheets-auth: GOOGLE_SERVICE_ACCOUNT_JSON required for write scope');
  }
  const apiKey = process.env.GOOGLE_SHEETS_API_KEY;
  if (apiKey) {
    return google.sheets({ version: 'v4', auth: apiKey });
  }
  throw new Error('no-sheets-auth');
}

// Bóc ID từ URL người dùng dán vào (giữ nguyên hàm cũ ở sheets-sync.ts,
// đưa về đây làm một-nguồn cho cả đường đọc lẫn ghi K7c).
export function extractSheetId(input: string): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  const m = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (m) return m[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}
