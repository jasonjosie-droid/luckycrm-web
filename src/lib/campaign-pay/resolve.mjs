// K-CAMPAIGN-PAY (kỳ 5 · D452 · 2026-09-21) · pure per-campaign Total Pay/Bonus
// resolver — LKCRM-side only (no /api/lpp/*, no schema, D428).
//
// 🟥 Google Ads settles payment per-CID (GoogleAdsAccount), NEVER per-campaign
// (D405). A per-campaign money number is only unambiguously REAL when its CID
// has EXACTLY ONE ENABLED campaign — then that sole campaign inherits the CID's
// number. Every other row (paused/removed campaign · CID with ≥2 or 0 ENABLED)
// → null → UI renders '—'. 🟥 NEVER pro-rate a CID's payment across campaigns
// (D405/D452) — no 30/30, no 50/50; the whole point is "real number or dash".
//
// ENABLED literal: Campaign.status is a free-form String written verbatim from
// Google Ads (sync-upsert.ts `status: str(c.status)`); the codebase compares the
// exact 'ENABLED' literal (alerts/rules.ts · reports.ts · widget-data.ts). We
// compare case-insensitively, mirroring AdsTab's `(status??'').toUpperCase()
// ==='PAUSED'` render precedent.
//
// Total Bonus MUST come from bonusFromAmounts (ARCH §7 THỪA KẾ · one source · no
// second copy of `netCost − pay`). Bonus may be NEGATIVE (D217 prepaid dư: paid
// 100, spent 60 ⇒ −40 = own un-spent money) — we do NOT clamp it here. The UI
// dashes '<0' at the call-site (bonusIsDash) so the raw state stays inspectable
// (D218 · formulas.mjs L71-74).
//
// 🟥 null ≠ 0 (D142 · X-13): the CID money fields are (number | null). null = the
// CID was never synced ⇒ '—' (missing data); a genuinely synced 0 = a real "paid
// $0" ⇒ '$0.00'. We PRESERVE null through the resolver, never coalesce it to 0.

import { bonusFromAmounts } from '../cockpit/formulas.mjs';

/**
 * True iff a (free-form) campaign status is Google Ads ENABLED, case-insensitive.
 * @param {string|null|undefined} status
 * @returns {boolean}
 */
export function isEnabledStatus(status) {
  return (status ?? '').toUpperCase() === 'ENABLED';
}

/**
 * Count ENABLED campaigns per accountId from a campaign list.
 * @param {ReadonlyArray<{accountId:number, status:(string|null|undefined)}>} campaigns
 * @returns {Map<number, number>}
 */
export function countEnabledByAccount(campaigns) {
  const counts = new Map();
  for (const c of campaigns) {
    if (!isEnabledStatus(c.status)) continue;
    counts.set(c.accountId, (counts.get(c.accountId) ?? 0) + 1);
  }
  return counts;
}

/**
 * Resolve ONE campaign's per-CID Total Pay/Bonus.
 * Returns real numbers ONLY when this campaign is ENABLED AND its CID has
 * exactly 1 ENABLED campaign; otherwise {null, null}. Never pro-rates.
 * netCostUsd/paymentsTotalUsd are the CID's USD amounts as (number | null):
 * null = never synced ⇒ preserved as null (X-13 '—'); a synced 0 = real "$0".
 * @param {{status:(string|null|undefined), enabledCountForAccount:number, netCostUsd:(number|null), paymentsTotalUsd:(number|null)}} input
 * @returns {{totalPayUsd:(number|null), totalBonusUsd:(number|null)}}
 */
export function resolveCampaignPay({ status, enabledCountForAccount, netCostUsd, paymentsTotalUsd }) {
  const sole = isEnabledStatus(status) && enabledCountForAccount === 1;
  if (!sole) return { totalPayUsd: null, totalBonusUsd: null };
  return {
    // null ≠ 0 (D142) — an un-synced CID stays '—', never becomes $0.00.
    totalPayUsd: paymentsTotalUsd == null ? null : paymentsTotalUsd,
    totalBonusUsd:
      netCostUsd == null || paymentsTotalUsd == null
        ? null
        : bonusFromAmounts(netCostUsd, paymentsTotalUsd),
  };
}

/**
 * Build Map<campaignId, {totalPayUsd, totalBonusUsd}> for a whole campaign list.
 * Counts ENABLED-per-account from the SAME list (internal consistency with the
 * rendered rows), then resolves each campaign.
 * @param {{campaigns:ReadonlyArray<{id:number, accountId:number, status:(string|null|undefined)}>, moneyByAccount:ReadonlyMap<number, {netCostUsd:(number|null), paymentsTotalUsd:(number|null)}>}} input
 * @returns {Map<number, {totalPayUsd:(number|null), totalBonusUsd:(number|null)}>}
 */
export function resolveCampaignPayByCampaign({ campaigns, moneyByAccount }) {
  const enabledCount = countEnabledByAccount(campaigns);
  const out = new Map();
  for (const c of campaigns) {
    // Missing account entry → treat money as un-synced (null), not 0 (D142).
    const money = moneyByAccount.get(c.accountId) ?? { netCostUsd: null, paymentsTotalUsd: null };
    out.set(
      c.id,
      resolveCampaignPay({
        status: c.status,
        enabledCountForAccount: enabledCount.get(c.accountId) ?? 0,
        netCostUsd: money.netCostUsd,
        paymentsTotalUsd: money.paymentsTotalUsd,
      }),
    );
  }
  return out;
}

/**
 * UI render rule for a Total Bonus cell: show '—' when the value is missing
 * (null) OR negative (D217 prepaid dư · D218). Kept as one pure rule so the
 * render never re-derives it (no drift).
 * @param {number|null} totalBonusUsd
 * @returns {boolean}
 */
export function bonusIsDash(totalBonusUsd) {
  return totalBonusUsd == null || totalBonusUsd < 0;
}
