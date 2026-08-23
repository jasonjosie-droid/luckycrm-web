// §K6-β3-a · D170 · D175 · D202 — wrapper thin cho `maskFields` foundation.
//
// 🟥 Mask Ở SERVER, KHÔNG mask ở client (cockpit §0 luật 5). Che UI = rò qua
// Network tab. Consumer phải PHÂN BIỆT null (mask) vs 0/undefined (giá trị thật).
//
// Field list `STAFF_MASKED_OFFER_FIELDS` thuộc miền `offers`, ở constants.ts.
// Logic mask gom về `@/lib/permissions/mask` (§K6-β3-a foundation).

import { maskFields } from '@/lib/permissions/mask';
import { STAFF_MASKED_OFFER_FIELDS } from './constants';

export function maskOfferForMember<T extends Record<string, unknown>>(
  row: T,
  showMoney: boolean,
): T {
  return maskFields(row, STAFF_MASKED_OFFER_FIELDS, showMoney);
}
