import { google } from 'googleapis';
import { ingestCommissionRows, type ImportRow } from './commission-import';

// Google Sheets commission sync.
//
// Auth strategy for MVP:
//   1) Service account JSON (env GOOGLE_SERVICE_ACCOUNT_JSON) — full read/write of shared sheets.
//   2) API key (env GOOGLE_SHEETS_API_KEY) — read-only, works for PUBLIC sheets only.
//   3) Neither → throws "no-sheets-auth".
//
// Sheet expected shape (first row = header, tolerant to snake/camel/space):
//   date | offer_name | gross_amount | currency | network? | matched_cid? | notes?
//
// Extract sheet ID from URL: https://docs.google.com/spreadsheets/d/<ID>/edit#gid=...

const HEADER_ALIAS: Record<string, string> = {
  date: 'date',
  'entry_date': 'date',
  'offer': 'offer_name',
  'offer_name': 'offer_name',
  'offername': 'offer_name',
  'gross': 'gross_amount',
  'gross_amount': 'gross_amount',
  'amount': 'gross_amount',
  'commission': 'gross_amount',
  'currency': 'currency',
  'ccy': 'currency',
  'network': 'network',
  'affiliate_network': 'network',
  'cid': 'matched_cid',
  'matched_cid': 'matched_cid',
  'account': 'matched_cid',
  'notes': 'notes',
  'note': 'notes',
  'comment': 'notes',
};

function normalizeHeader(h: string): string {
  const norm = h.toLowerCase().replace(/[\s-]+/g, '_').trim();
  return HEADER_ALIAS[norm] || norm;
}

export function extractSheetId(input: string): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  const m = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (m) return m[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

function getSheetsClient() {
  const saJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (saJson) {
    try {
      const creds = JSON.parse(saJson);
      const auth = new google.auth.GoogleAuth({
        credentials: creds,
        scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
      });
      return google.sheets({ version: 'v4', auth });
    } catch (err) {
      throw new Error('bad-service-account-json: ' + (err as Error).message);
    }
  }
  const apiKey = process.env.GOOGLE_SHEETS_API_KEY;
  if (apiKey) {
    return google.sheets({ version: 'v4', auth: apiKey });
  }
  throw new Error('no-sheets-auth');
}

export async function fetchSheetRows({
  sheetId,
  range = 'A:G',
}: {
  sheetId: string;
  range?: string;
}): Promise<{ headers: string[]; rows: Record<string, unknown>[] }> {
  const sheets = getSheetsClient();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range,
    valueRenderOption: 'UNFORMATTED_VALUE',
    dateTimeRenderOption: 'FORMATTED_STRING',
  });
  const values = (res.data.values as unknown[][]) || [];
  if (values.length === 0) return { headers: [], rows: [] };
  const rawHeaders = values[0].map((h) => String(h || '').trim()).filter(Boolean);
  const headers = rawHeaders.map(normalizeHeader);
  const rows: Record<string, unknown>[] = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (!row || row.every((c) => c == null || c === '')) continue;
    const obj: Record<string, unknown> = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = row[j] ?? null;
    }
    rows.push(obj);
  }
  return { headers, rows };
}

function toImportRows(rows: Record<string, unknown>[]): { rows: ImportRow[]; errors: Array<{ row: number; error: string }> } {
  const out: ImportRow[] = [];
  const errors: Array<{ row: number; error: string }> = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowIdx = i + 2;
    const date = normalizeDate(r.date);
    const offerName = r.offer_name ? String(r.offer_name).trim() : null;
    const grossAmount = normalizeAmount(r.gross_amount);
    const currency = normalizeCurrency(r.currency);
    const network = r.network ? String(r.network).trim() : null;
    const matchedCid = normalizeCid(r.matched_cid);
    const notes = r.notes ? String(r.notes).trim() : null;
    // L-4 v9 · Optional accrual columns (same aliases as XLSX path).
    const earnedRaw =
      r.earned_month ?? r.earnedmonth ?? r['kỳ'] ?? r.ky ?? r.period ?? null;
    const receivedRaw =
      r.received_at ?? r.receivedat ?? r['ngày_nhận'] ?? r.ngay_nhan ?? r.pay_date ?? null;
    const statusRaw = r.status ?? r['trạng_thái'] ?? r.trang_thai ?? null;

    if (!date) { errors.push({ row: rowIdx, error: 'invalid-date' }); continue; }
    if (!offerName) { errors.push({ row: rowIdx, error: 'missing-offer_name' }); continue; }
    if (grossAmount == null) { errors.push({ row: rowIdx, error: 'invalid-gross_amount' }); continue; }

    const earnedFromFile = normalizeEarnedMonthLocal(earnedRaw);
    const earnedMonth = earnedFromFile ?? priorMonthOfDate(date);
    const receivedAt = normalizeDate(receivedRaw);
    const status = normalizeStatusLocal(statusRaw);

    out.push({
      date,
      offerName,
      network,
      grossAmount,
      currency,
      matchedCid,
      notes,
      earnedMonth,
      receivedAt,
      status,
      earnedMonthFromFile: earnedFromFile != null,
      raw: r,
    });
  }
  return { rows: out, errors };
}

// Local mirrors to avoid coupling sheets-sync.ts to commission-import.ts export list.
// Same semantics as commission-import.ts equivalents; small duplicated code beats
// circular-ish import chain across two data-source modules.
function normalizeEarnedMonthLocal(v: unknown): string | null {
  if (v == null || v === '') return null;
  if (v instanceof Date) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}`;
  }
  const s = String(v).trim();
  const ym = s.match(/^(\d{4})[-\/](\d{1,2})$/);
  if (ym) return `${ym[1]}-${ym[2].padStart(2, '0')}`;
  const my = s.match(/^(\d{1,2})[-\/](\d{4})$/);
  if (my) return `${my[2]}-${my[1].padStart(2, '0')}`;
  const full = normalizeDate(v);
  return full ? full.slice(0, 7) : null;
}

const SHEET_VALID_STATUSES = new Set(['PENDING', 'APPROVED', 'DECLINED', 'RECEIVED']);
function normalizeStatusLocal(v: unknown): 'PENDING' | 'APPROVED' | 'DECLINED' | 'RECEIVED' {
  if (v == null || v === '') return 'RECEIVED';
  const s = String(v).trim().toUpperCase();
  if (s === 'PAID' || s === 'DONE' || s === 'PAYED') return 'RECEIVED';
  if (s === 'PEND') return 'PENDING';
  if (s === 'OK' || s === 'ACCEPTED') return 'APPROVED';
  if (s === 'REJECT' || s === 'REJECTED') return 'DECLINED';
  return SHEET_VALID_STATUSES.has(s) ? (s as 'PENDING' | 'APPROVED' | 'DECLINED' | 'RECEIVED') : 'RECEIVED';
}

function priorMonthOfDate(ymd: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(ymd);
  if (!m) return ymd.slice(0, 7);
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || mo < 1 || mo > 12) return ymd.slice(0, 7);
  const py = mo === 1 ? y - 1 : y;
  const pm = mo === 1 ? 12 : mo - 1;
  return `${py}-${String(pm).padStart(2, '0')}`;
}

function normalizeDate(v: unknown): string | null {
  if (v == null || v === '') return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'number') {
    const ms = (v - 25569) * 86400 * 1000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return null;
}

function normalizeAmount(v: unknown): number | null {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).replace(/[,\s]/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function normalizeCid(v: unknown): string | null {
  if (v == null || v === '') return null;
  const raw = String(v).replace(/\D/g, '');
  if (raw.length !== 10) return null;
  return `${raw.slice(0, 3)}-${raw.slice(3, 6)}-${raw.slice(6)}`;
}

// K3b V2 · D89 · Bỏ `.slice(0, 3)` và bỏ ép về `USD` (giả mạo · mất phân biệt USDT ↔ USD).
// Cùng luật như commission-import.normalizeCurrency — sheet KHÔNG từ chối, ingest ĐẾM.
function normalizeCurrency(v: unknown): string {
  if (v == null || v === '') return '';
  return String(v).trim().toUpperCase();
}

export async function previewSheet(sheetId: string, range?: string) {
  const { headers, rows: raw } = await fetchSheetRows({ sheetId, range });
  const { rows, errors } = toImportRows(raw);
  const byCurrency: Record<string, number> = {};
  const byOffer: Record<string, number> = {};
  for (const r of rows) {
    byCurrency[r.currency] = (byCurrency[r.currency] || 0) + r.grossAmount;
    byOffer[r.offerName] = (byOffer[r.offerName] || 0) + 1;
  }
  return {
    headers,
    rows,
    errors,
    summary: { total: rows.length, byCurrency, byOffer },
  };
}

export async function syncSheet({
  sheetId,
  range,
  workspaceId,
  batchId,
}: {
  sheetId: string;
  range?: string;
  workspaceId?: number | null;
  batchId?: string;
}) {
  const { rows: raw } = await fetchSheetRows({ sheetId, range });
  const { rows, errors } = toImportRows(raw);
  const result = await ingestCommissionRows(rows, {
    workspaceId: workspaceId ?? null,
    importSource: 'SHEETS',
    batchId: batchId || `SHEETS-${sheetId.slice(0, 8)}-${Date.now()}`,
  });
  return { ...result, errors, parsedRows: rows.length };
}
