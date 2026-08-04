import * as XLSX from 'xlsx';
import { prisma } from './db';
import { createHash } from 'crypto';

// XLSX standard schema (v1):
//   Required: date, offer_name, gross_amount, currency
//   Optional: network, matched_cid, notes
//
// Row uniqueness (dedup key): hash(date + offer_name + gross_amount + matched_cid)
// → re-upload same file idempotent, edits/appends work correctly.

export type ImportRow = {
  date: string; // YYYY-MM-DD normalized
  offerName: string;
  network: string | null;
  grossAmount: number;
  currency: string;
  matchedCid: string | null;
  notes: string | null;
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

function normalizeCurrency(v: unknown): string {
  if (v == null) return 'USD';
  const s = String(v).trim().toUpperCase().slice(0, 3);
  return /^[A-Z]{3}$/.test(s) ? s : 'USD';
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

    if (!date) { errors.push({ row: i + 2, error: 'invalid-date' }); continue; }
    if (!offerName) { errors.push({ row: i + 2, error: 'missing-offer_name' }); continue; }
    if (grossAmount == null) { errors.push({ row: i + 2, error: 'invalid-gross_amount' }); continue; }

    rows.push({
      date,
      offerName,
      network,
      grossAmount,
      currency,
      matchedCid,
      notes,
      raw: r,
    });
  }

  return { rows, errors };
}

// Ingest normalized rows into DB. Idempotent by (importSource, importBatchId, dedup key).
// - Auto-creates AffiliateOffer per unique offerName.
// - Skips rows already imported (matched by importBatchId).
export async function ingestCommissionRows(
  rows: ImportRow[],
  opts: { workspaceId?: number | null; importSource: 'XLSX' | 'SHEETS' | 'MANUAL' | 'API'; batchId?: string },
): Promise<{ imported: number; skipped: number; offersCreated: string[] }> {
  const batchId = opts.batchId || `${opts.importSource}-${Date.now()}`;
  const workspaceId = opts.workspaceId || null;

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

    await prisma.commissionEntry.create({
      data: {
        workspaceId,
        affiliateOfferId: offerId,
        entryDate: row.date,
        grossAmount: row.grossAmount,
        currency: row.currency,
        matchedCid: row.matchedCid,
        importSource: opts.importSource,
        importBatchId: rowKey,
        notes: row.notes,
      },
    });
    imported++;
  }

  return { imported, skipped, offersCreated };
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
