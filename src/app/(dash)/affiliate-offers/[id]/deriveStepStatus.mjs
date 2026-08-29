// §K1b-SPINE · kỳ 20260829-lkcrm-v2 · route-scoped pure fn.
//
// Sidecar `.mjs + .d.mts` (ARCH §5 "helper cần test hành vi ⇒ .mjs + .d.mts
// sidecar"). Lý do: V4 test `tests/kt-k1b-derive-step-status.test.mjs` cần
// IMPORT hàm THẬT để kiểm hành vi (LỚP A khuôn §K3a) — Node ESM không nạp
// `.ts` trực tiếp; sidecar cho phép import mà không mirror (D209 RULE-3).
// Cấm sibling `.ts` cùng basename (bẫy 8e — memory
// feedback_mjs_ts_sibling_basename_collision · LKCRM đã tắt output:'standalone'
// 2026-08-06 · next.config.mjs:9).
//
// Suy trạng thái dot của 5 step spine từ DATA đã fetch ở page.tsx (0 query
// mới · 0 fetch mới trong OfferSpine · MASTER c6 phán 5 step bám source
// page.tsx:45 HARD whitelist · bỏ Cockpit tab tổng · D23 Research đã gộp
// Profile).
//
// SpineData shape = subset OFFER_SELECT_FULL (page.tsx:107-114) · offer đã
// masked (page.tsx:125). Attention sâu cho Commission (VD saleRateVnd=null)
// là ROUND 2 · cần extend OFFER_SELECT_FULL._count filtered hoặc query bổ
// sung — nằm ngoài scope K1b "0 query mới".

export const SPINE_STEPS = Object.freeze([
  Object.freeze({ slug: 'profile', label: 'Profile' }),
  Object.freeze({ slug: 'ads', label: 'Ads' }),
  Object.freeze({ slug: 'commission', label: 'Commission' }),
  Object.freeze({ slug: 'cashflow', label: 'Cashflow' }),
  Object.freeze({ slug: 'history', label: 'History' }),
]);

export const SPINE_SLUGS = Object.freeze(SPINE_STEPS.map((s) => s.slug));

/**
 * @param {'profile'|'ads'|'commission'|'cashflow'|'history'} slug
 * @param {import('./deriveStepStatus').SpineData} data
 * @returns {'complete'|'attention'|'empty'}
 */
export function deriveStepStatus(slug, data) {
  switch (slug) {
    case 'profile': {
      const hasName = Boolean(data.offerName);
      const hasDomain = Boolean(data.landingDomain);
      const hasPayout = Boolean(data.payoutModel);
      if (hasName && hasDomain && hasPayout) return 'complete';
      if (hasName && !hasDomain) return 'attention';
      return 'empty';
    }
    case 'ads': {
      const adsCount = data._count.assignedAccounts + data._count.childOffers;
      if (adsCount > 0) return 'complete';
      return 'empty';
    }
    case 'commission': {
      if (data._count.commissions > 0) return 'complete';
      return 'empty';
    }
    case 'cashflow': {
      if (data._count.commissions > 0) return 'complete';
      return 'empty';
    }
    case 'history': {
      const created = data.createdAt instanceof Date ? data.createdAt.getTime() : new Date(data.createdAt).getTime();
      const updated = data.updatedAt instanceof Date ? data.updatedAt.getTime() : new Date(data.updatedAt).getTime();
      if (updated > created) return 'complete';
      return 'empty';
    }
    default: {
      const _exhaust = /** @type {never} */ (slug);
      void _exhaust;
      return 'empty';
    }
  }
}
