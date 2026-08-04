// Analytics Hub · Phase A · sort column whitelist enforcement.
// FIX-F6 · reject invalid sort col, fall back to per-tab default.
// SQL injection prevention: caller MUST feed the returned `col` into
// Prisma.sql`ORDER BY ${Prisma.raw(col)}` — the whitelist guarantees
// `col` is one of a known set of identifiers, never user-controlled
// arbitrary text.
//
// Owns the single source of truth for the whitelist (imported from
// deep-link-schema.ts to avoid divergence). Kept as a separate module
// so a future audit can grep every `resolveSort()` call site.

import { SORT_COLS, DEFAULT_SORT, type Order, type TabSlug } from './deep-link-schema';

export function resolveSort(tab: TabSlug, rawCol: string | null | undefined, rawOrder: string | null | undefined): {
  col: string;
  order: Order;
} {
  const list = SORT_COLS[tab];
  const def = DEFAULT_SORT[tab];
  const col = rawCol && (list as readonly string[]).includes(rawCol) ? rawCol : def.col;
  const order: Order = rawOrder === 'asc' || rawOrder === 'desc' ? rawOrder : def.order;
  return { col, order };
}

export function isValidSortCol(tab: TabSlug, col: string): boolean {
  return (SORT_COLS[tab] as readonly string[]).includes(col);
}

export { SORT_COLS, DEFAULT_SORT };
