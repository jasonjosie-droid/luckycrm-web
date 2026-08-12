// IA/N1a (2026-08-12) — MASK MEMBER server-side (RBAC-3 default per PLAN-IA §6.2).
//
// 🟥 Mask Ở SERVER, KHÔNG mask ở client (cockpit §0 luật 5). Che UI = rò qua
// Network tab. Consumer phải PHÂN BIỆT null (mask) vs 0/undefined (giá trị thật).
//
// Danh sách field mask: MEMBER_MASKED_OFFER_FIELDS ở constants.ts (1 nguồn).

import { MEMBER_MASKED_OFFER_FIELDS } from './constants';

/**
 * Mask 1 offer row cho MEMBER. `showMoney=true` ⇒ trả nguyên. `false` ⇒ null
 * các khoá tiền trong MEMBER_MASKED_OFFER_FIELDS.
 *
 * Immutable — trả object mới, không mutate input.
 */
export function maskOfferForMember<T extends Record<string, unknown>>(
  row: T,
  showMoney: boolean,
): T {
  if (showMoney) return row;
  const out = { ...row } as Record<string, unknown>;
  for (const k of MEMBER_MASKED_OFFER_FIELDS) {
    if (k in out) out[k] = null;
  }
  return out as T;
}
