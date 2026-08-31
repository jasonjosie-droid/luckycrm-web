// §K-AXIS-DIAGRAM · kỳ 20260829-lkcrm-v2 · route-scoped pure fn.
//
// Sidecar `.mjs + .d.mts` (ARCH §5 "helper cần test hành vi ⇒ .mjs + .d.mts
// sidecar"). Test kt-k1b-spine.test.mjs imports the real function to check
// behaviour (D209 RULE-3, no mirror). Cấm sibling `.ts` cùng basename
// (feedback_mjs_ts_sibling_basename_collision · LKCRM tắt output:'standalone').
//
// Suy trạng thái dot của 6 step spine từ DATA đã fetch ở page.tsx (L-03 · 0
// query mới trong OfferSpine).
//
// D319 (30/08) SUPERSEDES §K1b vế "ĐẶT TRÊN tab bar sẵn có": spine and tab bar
// merged into ONE diagram axis. 5 steps → 6 (cockpit/Tổng quan joined the axis).
// Labels move from EN → VI per D302 + D318 (chữ hiển thị VI, slug máy giữ EN).

// hueSlot per stage · D327 FIX-2 · MASTER ruled mapping · S-17 adjacency-safe.
// cockpit → null (aggregate summary is NOT a lifecycle phase, absence of hue is
// the design · MASTER-approved reasoning). Adjacent-pair OKLCH distances all
// clear the S-17 25° floor: cyan↔orange 176° · orange↔violet 105° · violet↔green
// 127° · green↔rose 148°. Enforced by G-06 S-17 assertions below.
export const SPINE_STEPS = Object.freeze([
  Object.freeze({ slug: 'cockpit',    label: 'Tổng quan', hueSlot: null }),
  Object.freeze({ slug: 'profile',    label: 'Hồ sơ',      hueSlot: 'cyan' }),
  Object.freeze({ slug: 'ads',        label: 'Quảng cáo',  hueSlot: 'orange' }),
  Object.freeze({ slug: 'commission', label: 'Hoa hồng',   hueSlot: 'violet' }),
  Object.freeze({ slug: 'cashflow',   label: 'Dòng tiền',  hueSlot: 'green' }),
  Object.freeze({ slug: 'history',    label: 'Lịch sử',    hueSlot: 'rose' }),
]);

export const SPINE_SLUGS = Object.freeze(SPINE_STEPS.map((s) => s.slug));

/**
 * @param {'cockpit'|'profile'|'ads'|'commission'|'cashflow'|'history'} slug
 * @param {import('./deriveStepStatus').SpineData} data
 * @returns {'complete'|'attention'|'empty'}
 */
export function deriveStepStatus(slug, data) {
  switch (slug) {
    case 'cockpit': {
      // MASTER phán 30/08: cockpit reuses the `ads` predicate — "is there
      // anything to show here" reduces to "does the project have at least one
      // CID assigned (own or via a child ref)". This APPROXIMATES the SQL
      // count CockpitTab.tsx runs (GoogleAdsAccount WHERE affiliateOfferId
      // matches parent OR child); edge divergence possible, tracked as ship
      // §OUTCOME follow-up, not a blocker for this block.
      const cid = data._count.assignedAccounts + data._count.childOffers;
      if (cid > 0) return 'complete';
      return 'empty';
    }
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
