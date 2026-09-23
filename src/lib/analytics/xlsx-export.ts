// Analytics Hub · Phase B · XLSX export.
//
// D17 export + FIX-P4 rate limit + FIX-F4 row cap + FIX-G1 column mask.
// SheetJS `xlsx` (0.18.5) already vendored. Rate limit + audit hook
// live in the POST /api/analytics-hub/export route.

import type { TabSlug } from './deep-link-schema';
import * as XLSX from 'xlsx';

export const EXPORT_RATE_LIMIT = { windowMs: 60 * 60 * 1000, limit: 10 } as const;
export const EXPORT_ROW_HARD_CAP = 10_000;

/**
 * K11 (D95): 4 bucket phản chiếu thang bậc — refactor 1-1 sang STAFF/LEADER/FOUNDER/SYSTEM.
 * ⚠️ HỆ QUẢ NỚI QUYỀN: người trước đây có `role='ADMIN'` DB (mask class LEADER, che
 * `hiddenLimitAmount`) sau migration V8 thành `role='FOUNDER'` (bucket FOUNDER = full
 * sheet). Đây là NỚI, đúng ánh xạ D95 — ghi ra để không lặng lẽ xảy ra.
 */
export type ExportRoleClass = 'STAFF' | 'LEADER' | 'FOUNDER' | 'SYSTEM';

/**
 * Columns each role class MUST NOT see. Callers apply the mask by
 * dropping matching keys from the row objects before serializing.
 *
 * SYSTEM/FOUNDER = full sheet (empty mask).
 */
export const EXPORT_COLUMN_MASK: Record<ExportRoleClass, readonly string[]> = {
  STAFF: ['loginEmail', 'paymentMethodLast4', 'hiddenLimitAmount'],
  LEADER: ['hiddenLimitAmount'],
  FOUNDER: [],
  SYSTEM: [],
};

export function maskRowForRole<R extends Record<string, unknown>>(row: R, roleClass: ExportRoleClass): Partial<R> {
  const drop = EXPORT_COLUMN_MASK[roleClass];
  if (!drop.length) return row;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if ((drop as readonly string[]).includes(k)) continue;
    out[k] = v;
  }
  return out as Partial<R>;
}

/** Coerce DB role string → export mask class. Unknowns fall back to STAFF (most restrictive). */
export function roleClassFromDb(role: string, isElevated: boolean): ExportRoleClass {
  if (isElevated || role === 'SYSTEM') return 'SYSTEM';
  if (role === 'FOUNDER') return 'FOUNDER';
  if (role === 'LEADER') return 'LEADER';
  return 'STAFF';
}

export type ExportRequest = {
  tab: TabSlug;
  filters: Record<string, string | number | boolean | undefined>;
  columns?: readonly string[];   // optional user-selected whitelist (still masked)
  limit?: number;                // clamped ≤ EXPORT_ROW_HARD_CAP
};

/**
 * Generate an XLSX buffer for a set of rows. Applies FIX-G1 mask + FIX-F4
 * hard row cap. Empty rows → 1-row sheet with a "no data" placeholder so the
 * downloaded file is not a mystery.
 */
export function generateXlsx<R extends Record<string, unknown>>(
  rows: readonly R[],
  tab: TabSlug,
  roleClass: ExportRoleClass,
): Buffer {
  const capped = rows.slice(0, EXPORT_ROW_HARD_CAP);
  const masked = capped.map((r) => maskRowForRole(r, roleClass));

  const wb = XLSX.utils.book_new();
  let ws: XLSX.WorkSheet;
  if (masked.length === 0) {
    ws = XLSX.utils.aoa_to_sheet([['(no rows)']]);
  } else {
    ws = XLSX.utils.json_to_sheet(masked as Record<string, unknown>[]);
  }
  // Sheet name — XLSX caps at 31 chars, no []:*?/\
  const safe = String(tab).replace(/[[\]:*?/\\]/g, '').slice(0, 31);
  XLSX.utils.book_append_sheet(wb, ws, safe || 'sheet');

  const raw = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  return raw as Buffer;
}
