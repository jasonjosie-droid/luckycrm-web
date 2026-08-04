// Analytics Hub · Phase A · XLSX export contract (SKELETON).
//
// D17 export + FIX-P4 rate limit + FIX-F4 row cap + FIX-G1 column mask.
// Phase A ships type contracts + column mask constants; Phase B lands
// the SheetJS generator + POST /api/analytics-hub/export handler.
//
// Rate limit contract (Phase B):
//   - 10 requests / hour / (user + IP) — reuse existing `rate-limit.ts`
//   - LIMIT 10000 rows hard cap; exceed → 400 { error: 'too_many_rows' }
//   - Audit action `analytics-hub.export.<tab>` per FIX-P5
//
// The `xlsx` package is already installed (used by commission ingest
// module) — no new dep. `xlsx-js-style` also available for styled cells.

import type { TabSlug } from './deep-link-schema';

export const EXPORT_RATE_LIMIT = { windowMs: 60 * 60 * 1000, limit: 10 } as const;
export const EXPORT_ROW_HARD_CAP = 10_000;

/**
 * Role classes used by column mask (FIX-G1). Broader classes than the
 * DB role enum because the mask logic collapses OWNER/ADMIN → LEADER
 * bucket (both see loginEmail) while SYSTEM/FOUNDER get the full sheet.
 */
export type ExportRoleClass = 'MEMBER' | 'LEADER' | 'ADMIN' | 'SYSTEM';

/**
 * Columns each role class MUST NOT see. Callers apply the mask by
 * dropping matching keys from the row objects before serializing.
 *
 * SYSTEM/OWNER/FOUNDER = full sheet (empty mask).
 */
export const EXPORT_COLUMN_MASK: Record<ExportRoleClass, readonly string[]> = {
  MEMBER: ['loginEmail', 'paymentMethodLast4', 'hiddenLimitAmount'],
  LEADER: ['hiddenLimitAmount'],
  ADMIN: [],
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

/** Coerce DB role string → export mask class. Unknowns fall back to MEMBER (most restrictive). */
export function roleClassFromDb(role: string, isSystem: boolean): ExportRoleClass {
  if (isSystem || role === 'SYSTEM') return 'SYSTEM';
  if (role === 'FOUNDER' || role === 'OWNER') return 'ADMIN';
  if (role === 'ADMIN' || role === 'LEADER' || role === 'MANAGER') return 'LEADER';
  return 'MEMBER';
}

export type ExportRequest = {
  tab: TabSlug;
  filters: Record<string, string | number | boolean | undefined>;
  columns?: readonly string[];   // optional user-selected whitelist (still masked)
  limit?: number;                // clamped ≤ EXPORT_ROW_HARD_CAP
};

/**
 * Generate an XLSX buffer for a set of rows.
 *
 * Phase A: throws. Phase B: SheetJS `write` invocation + column mask +
 * row cap enforcement.
 */
export function generateXlsx<R extends Record<string, unknown>>(
  _rows: readonly R[],
  _tab: TabSlug,
  _roleClass: ExportRoleClass,
): Buffer {
  throw new Error('xlsx-export.generateXlsx: not implemented — Phase B (D17 · FIX-P4 · FIX-G1)');
}
