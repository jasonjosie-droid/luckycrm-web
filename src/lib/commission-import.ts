import * as XLSX from 'xlsx';
import { prisma } from './db';
import { createHash } from 'crypto';
import { priorMonthOf } from './analytics/earned-month';

// XLSX standard schema (v1):
//   Required: date, offer_name, gross_amount, currency
//   Optional: network, matched_cid, notes
//
// L-4 v9 (2026-08-05) optional accrual columns — aliases accepted:
//   earnedMonth  ← earned_month | kỳ | period | ky (canonical "YYYY-MM")
//                    If absent → fallback = priorMonthOf(date), backfilled=true.
//                    Jason chốt: đối tác net-30 → assumption đúng; đối tác net-7
//                    → PHẢI có cột earnedMonth tường minh trong XLSX.
//   receivedAt   ← received_at | ngày nhận | ngay_nhan | pay_date (parseable date)
//                    Default null.
//   status       ← status | trạng thái | trang_thai
//                    Values: PENDING | APPROVED | DECLINED | RECEIVED.
//                    Default = RECEIVED (matches DB default + N4 chia tiền axis).
//
// Row uniqueness (dedup key): hash(date + offer_name + gross_amount + matched_cid)
// → re-upload same file idempotent, edits/appends work correctly.

const VALID_STATUSES = ['PENDING', 'APPROVED', 'DECLINED', 'RECEIVED'] as const;
type CommissionStatus = typeof VALID_STATUSES[number];

export type ImportRow = {
  date: string; // YYYY-MM-DD normalized
  offerName: string;
  network: string | null;
  grossAmount: number;
  currency: string;
  matchedCid: string | null;
  notes: string | null;
  // L-4 N2/N4 optional accrual columns.
  earnedMonth: string | null;    // "YYYY-MM" or null → filled by fallback at ingest
  receivedAt: string | null;     // ISO date string or null
  status: CommissionStatus;      // default RECEIVED
  earnedMonthFromFile: boolean;  // true when XLSX had the column populated (no fallback)
  raw: Record<string, unknown>;
};

export type ImportResult = {
  ok: boolean;
  batchId: string;
  totalRows: number;
  imported: number;
  skipped: number;
  errors: Array<{ row: number; error: string }>;
  offers: string[]; // newly created offer names
};

const REQUIRED_COLS = ['date', 'offer_name', 'gross_amount', 'currency'];

function normalizeDate(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'number') {
    // Excel serial date (days since 1900-01-01, with Excel's 1900 leap-year bug)
    const ms = (v - 25569) * 86400 * 1000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  // Try common formats: 2026-07-29, 29/07/2026, 07/29/2026
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  // Fallback: try Date parse
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return null;
}

function normalizeAmount(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).replace(/[,\s]/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function normalizeCid(v: unknown): string | null {
  if (v == null) return null;
  const raw = String(v).replace(/\D/g, '');
  if (raw.length !== 10) return null;
  return `${raw.slice(0, 3)}-${raw.slice(3, 6)}-${raw.slice(6)}`;
}

// K3b V2 · D89 · Bỏ `.slice(0, 3)` và bỏ ép về `USD` (giả mạo · mất phân biệt USDT ↔ USD).
// Trả về mã đơn vị TRIM+UPPER nguyên vẹn; caller (ingestCommissionRows) tra `Currency` (SoT).
// Rỗng ⇒ trả '' — dòng vẫn insert với `currencyId=null`, đếm trong `unresolvedCurrencies`
// (D-gate `feedback_data_gate_needs_a_writer`: sheet/file KHÔNG từ chối, ĐẾM + hiện).
function normalizeCurrency(v: unknown): string {
  if (v == null) return '';
  return String(v).trim().toUpperCase();
}

// L-4 v9 · Normalize XLSX earnedMonth cell. Accepts "YYYY-MM", "YYYY/MM",
// "M/YYYY", or a full date (falls back to its month prefix).
function normalizeEarnedMonth(v: unknown): string | null {
  if (v == null || v === '') return null;
  if (v instanceof Date) {
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}`;
  }
  const s = String(v).trim();
  const ym = s.match(/^(\d{4})[-\/](\d{1,2})$/);
  if (ym) return `${ym[1]}-${ym[2].padStart(2, '0')}`;
  const my = s.match(/^(\d{1,2})[-\/](\d{4})$/);
  if (my) return `${my[2]}-${my[1].padStart(2, '0')}`;
  // Full date → month prefix.
  const full = normalizeDate(v);
  return full ? full.slice(0, 7) : null;
}

function normalizeStatus(v: unknown): CommissionStatus {
  if (v == null || v === '') return 'RECEIVED';
  const s = String(v).trim().toUpperCase();
  // Accept aliases.
  if (s === 'PAID' || s === 'PAYED' || s === 'DONE') return 'RECEIVED';
  if (s === 'PEND' || s === 'ĐANG DUYỆT') return 'PENDING';
  if (s === 'OK' || s === 'ACCEPTED') return 'APPROVED';
  if (s === 'REJECT' || s === 'REJECTED' || s === 'CHARGEBACK') return 'DECLINED';
  return (VALID_STATUSES as readonly string[]).includes(s) ? (s as CommissionStatus) : 'RECEIVED';
}

function hashKey(row: ImportRow): string {
  const key = `${row.date}|${row.offerName.toLowerCase()}|${row.grossAmount}|${row.matchedCid || ''}`;
  return createHash('sha256').update(key).digest('hex').slice(0, 16);
}

// Parse XLSX buffer into normalized ImportRows.
// Column names case-insensitive, tolerant of variations (offerName, offer name, Offer Name).
export function parseXlsxBuffer(buf: Buffer): { rows: ImportRow[]; errors: Array<{ row: number; error: string }> } {
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: true });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) return { rows: [], errors: [{ row: 0, error: 'no-sheet' }] };
  const sheet = wb.Sheets[sheetName];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: null,
    blankrows: false,
  });

  const rows: ImportRow[] = [];
  const errors: Array<{ row: number; error: string }> = [];

  // Normalize column keys to lowercase snake
  for (let i = 0; i < raw.length; i++) {
    const r = raw[i];
    const norm: Record<string, unknown> = {};
    for (const k of Object.keys(r)) {
      const key = k.toLowerCase().replace(/[\s-]+/g, '_');
      norm[key] = r[k];
    }
    const date = normalizeDate(norm.date);
    const offerName = norm.offer_name ? String(norm.offer_name).trim() : null;
    const grossAmount = normalizeAmount(norm.gross_amount);
    const currency = normalizeCurrency(norm.currency);
    const network = norm.network ? String(norm.network).trim() : null;
    const matchedCid = normalizeCid(norm.matched_cid);
    const notes = norm.notes ? String(norm.notes).trim() : null;
    // L-4 v9 · Optional accrual columns. Multiple aliases per L-4 header note.
    const earnedRaw =
      norm.earned_month ?? norm.earnedmonth ?? norm['kỳ'] ?? norm.ky ?? norm.period ?? null;
    const receivedRaw =
      norm.received_at ?? norm.receivedat ?? norm['ngày_nhận'] ?? norm.ngay_nhan ?? norm.pay_date ?? null;
    const statusRaw =
      norm.status ?? norm['trạng_thái'] ?? norm.trang_thai ?? null;

    if (!date) { errors.push({ row: i + 2, error: 'invalid-date' }); continue; }
    if (!offerName) { errors.push({ row: i + 2, error: 'missing-offer_name' }); continue; }
    if (grossAmount == null) { errors.push({ row: i + 2, error: 'invalid-gross_amount' }); continue; }

    const earnedFromFile = normalizeEarnedMonth(earnedRaw);
    const earnedMonth = earnedFromFile ?? priorMonthOf(date); // fallback net-30
    const receivedAt = normalizeDate(receivedRaw); // returns "YYYY-MM-DD" or null
    const status = normalizeStatus(statusRaw);

    rows.push({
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

  return { rows, errors };
}

// Ingest normalized rows into DB. Idempotent by (importSource, importBatchId, dedup key).
// - Auto-creates AffiliateOffer per unique offerName.
// - Skips rows already imported (matched by importBatchId).
// - K3b V2: resolve currencyId per row via `Currency` (SoT · D89). Không có trong bảng
//   ⇒ vẫn insert (float legacy) + đếm `unresolvedCurrencies` — D-gate cho UI hiện.
export async function ingestCommissionRows(
  rows: ImportRow[],
  opts: { workspaceId?: number | null; importSource: 'XLSX' | 'SHEETS' | 'MANUAL' | 'API'; batchId?: string },
): Promise<{ imported: number; skipped: number; offersCreated: string[]; unresolvedCurrencies: Record<string, number> }> {
  const batchId = opts.batchId || `${opts.importSource}-${Date.now()}`;
  const workspaceId = opts.workspaceId || null;

  // K3b V2 · D89 · Pre-load Currency table (active) một lần — resolve per row bằng Map.
  // Sheet/import ⇒ KHÔNG từ chối mã lạ, đếm để hiện lên UI (D-gate `feedback_data_gate_needs_a_writer`).
  const currencyRows = await prisma.currency.findMany({
    where: { active: true },
    select: { id: true, code: true },
  });
  const currencyByCode = new Map(currencyRows.map((c) => [c.code, c.id]));
  const unresolvedCurrencies: Record<string, number> = {};

  // Dedup keys existing in DB for this workspace + source (last 90 days)
  const cutoff = new Date(Date.now() - 90 * 86400 * 1000);
  const existing = await prisma.commissionEntry.findMany({
    where: {
      workspaceId,
      importSource: opts.importSource,
      createdAt: { gte: cutoff },
    },
    select: { importBatchId: true },
  });
  const existingKeys = new Set(existing.map((e) => e.importBatchId).filter(Boolean) as string[]);

  const offersByName = new Map<string, number>();
  const offersCreated: string[] = [];
  let imported = 0;
  let skipped = 0;

  for (const row of rows) {
    const rowKey = `${batchId}-${hashKey(row)}`;
    if (existingKeys.has(rowKey)) { skipped++; continue; }

    // Find-or-create offer (auto-create if new).
    //
    // Dashboard v1 Phase A (2026-08-04) — old unique `(workspaceId, offerName)`
    // replaced by `(workspaceId, landingDomain, refCode)`. Upsert compound-key
    // pattern no longer applies. Import-time we don't know landingDomain/refCode
    // (Campaign auto-match fills later), so use findFirst-by-name + create with
    // refCode=NULL. Postgres NULL semantics in UNIQUE = each NULL row distinct,
    // so multiple imports with empty landingDomain do not collide.
    let offerId = offersByName.get(row.offerName);
    if (!offerId) {
      let offer = await prisma.affiliateOffer.findFirst({
        where: { workspaceId, offerName: row.offerName },
      });
      if (offer) {
        await prisma.affiliateOffer.update({
          where: { id: offer.id },
          data: { updatedAt: new Date() },
        });
      } else {
        offer = await prisma.affiliateOffer.create({
          data: {
            workspaceId,
            offerName: row.offerName,
            affiliateNetwork: row.network,
            landingDomain: '', // filled when Campaign auto-match sets it
            refCode: null,     // NULL until landingDomain known — see unique note above
            defaultCurrency: row.currency,
            payoutModel: 'CPA',
            status: 'ACTIVE',
          },
        });
        offersCreated.push(row.offerName);
      }
      offerId = offer.id;
      offersByName.set(row.offerName, offerId);
    }

    // K3b V2 · Resolve currencyId qua Currency table; không có ⇒ null (float legacy) + đếm.
    const currencyId = row.currency ? (currencyByCode.get(row.currency) ?? null) : null;
    if (row.currency && currencyId == null) {
      unresolvedCurrencies[row.currency] = (unresolvedCurrencies[row.currency] || 0) + 1;
    }

    await prisma.commissionEntry.create({
      data: {
        workspaceId,
        affiliateOfferId: offerId,
        entryDate: row.date,
        grossAmount: row.grossAmount,
        currency: row.currency,
        currencyId, // K3b V1 · SoT — null nếu mã không có trong Currency (đã đếm ở trên)
        matchedCid: row.matchedCid,
        importSource: opts.importSource,
        importBatchId: rowKey,
        notes: row.notes,
        // L-4 N2/N4 · Persist accrual axis fields. earnedMonthFromFile=false
        // means we derived earnedMonth via priorMonthOf(date) — mark backfilled=true
        // so the UI shows the "~" glyph and Jason can override per row.
        earnedMonth: row.earnedMonth,
        receivedAt: row.receivedAt ? new Date(row.receivedAt) : null,
        status: row.status,
        backfilled: !row.earnedMonthFromFile,
      },
    });
    imported++;
  }

  return { imported, skipped, offersCreated, unresolvedCurrencies };
}

// Preview parse without touching DB — for UI dry-run.
export function previewXlsx(buf: Buffer): { rows: ImportRow[]; errors: Array<{ row: number; error: string }>; summary: { total: number; byCurrency: Record<string, number>; byOffer: Record<string, number> } } {
  const { rows, errors } = parseXlsxBuffer(buf);
  const byCurrency: Record<string, number> = {};
  const byOffer: Record<string, number> = {};
  for (const r of rows) {
    byCurrency[r.currency] = (byCurrency[r.currency] || 0) + r.grossAmount;
    byOffer[r.offerName] = (byOffer[r.offerName] || 0) + 1;
  }
  return { rows, errors, summary: { total: rows.length, byCurrency, byOffer } };
}
