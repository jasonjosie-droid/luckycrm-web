// K-MONEY-GRAIN · kỳ 4 · α (w-money-a · 2026-09-20) · K-AUDIT-META-V2 · pure delta helper
//
// Field-by-field delta between two flat objects. Pure — no Prisma · no audit.ts
// dependency · runnable under `node --test` without a loader. Consumer is
// `structured-meta.mjs :: emitStructuredAudit` (which imports the runtime
// `audit()` writer) and downstream callers computing before/after diffs.
//
// D148 THỪA KẾ: `import { computeDelta } from '@/lib/audit/delta'` server or
// client · zero side effects.

/**
 * @typedef {Object} AuditDelta
 * @property {string} field
 * @property {unknown} before
 * @property {unknown} after
 */

/**
 * Compute a field-by-field delta between two flat objects. Skips fields whose
 * values are strictly equal after normalisation. Prisma Decimal coerces to
 * string · Date to ISO · BigInt to string · undefined→undefined is skipped.
 * Result order matches the `fields` array when provided, else the union of
 * keys from both inputs.
 *
 * @template {Record<string, unknown>} T
 * @param {T | null | undefined} before
 * @param {T | null | undefined} after
 * @param {ReadonlyArray<keyof T>} [fields]
 * @returns {AuditDelta[]}
 */
export function computeDelta(before, after, fields) {
  const b = /** @type {Record<string, unknown>} */ (before ?? {});
  const a = /** @type {Record<string, unknown>} */ (after ?? {});
  const keys = fields && fields.length
    ? /** @type {ReadonlyArray<string>} */ (/** @type {unknown} */ (fields))
    : Array.from(new Set([...Object.keys(b), ...Object.keys(a)]));
  const out = /** @type {AuditDelta[]} */ ([]);
  for (const k of keys) {
    const bv = normalizeValue(b[k]);
    const av = normalizeValue(a[k]);
    if (bv === undefined && av === undefined) continue;
    if (equal(bv, av)) continue;
    out.push({ field: k, before: bv ?? null, after: av ?? null });
  }
  return out;
}

/**
 * Coerce non-JSON-safe values (Decimal · Date · BigInt) into JSON primitives.
 * Returns undefined for undefined; passes null verbatim.
 * @param {unknown} v
 * @returns {unknown}
 */
export function normalizeValue(v) {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v === 'bigint') return v.toString();
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  if (typeof v === 'object' && v !== null) {
    // Prisma Decimal · duck-typed check without importing Prisma runtime types.
    const maybe = /** @type {{ toString?: () => string, toFixed?: (n: number) => string }} */ (v);
    if (typeof maybe.toFixed === 'function' && typeof maybe.toString === 'function') {
      try { return maybe.toString(); } catch { /* fall through */ }
    }
  }
  return v;
}

function equal(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return false;
  if (typeof a !== typeof b) return false;
  if (typeof a === 'object') {
    try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
  }
  return false;
}
