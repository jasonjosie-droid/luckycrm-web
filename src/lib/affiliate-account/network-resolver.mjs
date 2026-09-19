// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α (w-app-a · 2026-09-15) · D441 + Q-84 Finding A
// K-MONEY-GRAIN · kỳ 4 · α (w-money-a · 2026-09-20) · HF-Bug1 taxonomy priority
//
// Pure display resolver — kind=marketplace reads networkKey verbatim;
// kind=self-hosted picks the display name from the linked offer, giving
// priority to the explicit `offer.affiliateNetwork` taxonomy value when set
// (HF-Bug1 · kỳ 4 · Cách B). If `offer.affiliateNetwork` is null / empty,
// falls back to deriving from `offer.projectCode` prefix (kỳ 3 shape).
// Zero data mutation · runs at display time.
//
// HF-Bug1 rationale (Master 5 handoff §1.2 · Master 6 phán Cách B):
//   Before kỳ 4, a self-hosted row with `offer.affiliateNetwork='Rewardful'`
//   still rendered "EVER (self-hosted)" because the resolver only looked at
//   projectCode. Taxonomy priority = user-set taxonomy wins over implicit
//   prefix derivation. Kind cascade discipline (kind flip on offer network
//   change) lives in `@/lib/affiliate-offers/kind-cascade` — resolver stays
//   pure display.
//
// Consumers:
//   γ /affiliate-accounts list tablist keying (Master 5 phán 15/09 D441)
//   γ /affiliate-accounts/[id] IdentityHeader composite title
//   β /affiliate-profiles/[id] network-accounts tab · network cell rendering
//
// D148 THỪA KẾ: import via `@/lib/affiliate-account/network-resolver`
// server or client · pure (no Prisma · no fetch · no server-only).

import {
  NETWORK_PROVIDER_MAP,
  deriveNetworkFromProjectCode,
  hueSlugForNetworkKey,
  iconInitialsForNetworkKey,
} from './network-provider-map.mjs';

/**
 * @typedef {Object} AccountForResolver
 * @property {string} networkKey
 * @property {number | null} selfHostedOfferId
 * @property {{ projectCode?: string | null, affiliateNetwork?: string | null } | null} [selfHostedOffer]
 */

/**
 * Resolve the DISPLAY network name for an AffiliateNetworkAccount row.
 *
 *   kind=self-hosted (selfHostedOfferId != null):
 *     PRIORITY 1 · selfHostedOffer.affiliateNetwork (explicit taxonomy)
 *                 when non-empty string → return verbatim.
 *     PRIORITY 2 · derive from selfHostedOffer.projectCode via
 *                 `deriveNetworkFromProjectCode` (prefix map fallback).
 *     Ignores literal `networkKey` even if that column holds 'self-hosted' -
 *     the D441 GUARD: never key a tablist off a placeholder string.
 *
 *   kind=marketplace (selfHostedOfferId == null) → return networkKey
 *     verbatim (Impact · CJ · ShareASale · ...).
 *
 * @param {AccountForResolver} account
 * @returns {string} Display name (never empty; never null)
 */
export function resolveNetworkName(account) {
  if (!account || typeof account !== 'object') return 'unknown';
  if (account.selfHostedOfferId != null) {
    // Priority 1 · explicit taxonomy set on the linked offer
    const explicit = account.selfHostedOffer?.affiliateNetwork;
    if (typeof explicit === 'string' && explicit.length) {
      return explicit;
    }
    // Priority 2 · derive from projectCode prefix (kỳ 3 baseline path)
    const pc = account.selfHostedOffer?.projectCode ?? null;
    return deriveNetworkFromProjectCode(pc);
  }
  const raw = account.networkKey;
  if (typeof raw !== 'string' || !raw.length) return 'unknown';
  // Match registry name casing when we know it; otherwise use raw.
  const entry = NETWORK_PROVIDER_MAP[raw.toLowerCase()];
  return entry ? entry.displayName : raw;
}

/**
 * Resolve the hueSlug for a row · used by γ NetworkTablist tab-icon color.
 *   Marketplace → hueSlug from networkKey.
 *   Self-hosted → hueSlug for the resolved provider (Priority 1 taxonomy
 *     value first, else prefix-derived provider). Fallback: 'accent'.
 *
 * @param {AccountForResolver} account
 * @returns {string} hueSlug (matches --aac-net-<hueSlug> · never empty)
 */
export function resolveNetworkHue(account) {
  if (!account || typeof account !== 'object') return 'accent';
  if (account.selfHostedOfferId != null) {
    // resolveNetworkName already encodes the Priority 1 → Priority 2 cascade;
    // reuse it so hue tracking is guaranteed identical to display name.
    const disp = resolveNetworkName(account);
    const key = disp.toLowerCase().split(' ')[0]; // "CJ Affiliate" → "cj"
    return hueSlugForNetworkKey(key);
  }
  return hueSlugForNetworkKey(account.networkKey);
}

/**
 * Icon initials (2 chars) for a row's network. Used as fallback text inside
 * `.aac-tab-icon` and `.aac-hero-icon` when no image asset available.
 * Same Priority 1 → Priority 2 cascade as resolveNetworkName / hue.
 *
 * @param {AccountForResolver} account
 * @returns {string} 2-char initials
 */
export function resolveNetworkIconInitials(account) {
  if (!account || typeof account !== 'object') return '??';
  if (account.selfHostedOfferId != null) {
    const disp = resolveNetworkName(account);
    const key = disp.toLowerCase().split(' ')[0];
    return iconInitialsForNetworkKey(key);
  }
  return iconInitialsForNetworkKey(account.networkKey);
}

/**
 * Group accounts by resolved network name. Returns an array preserving input
 * order of first occurrence · consumer γ tablist uses this to build the
 * tab-header set. Empty tabs (0 accounts) are naturally absent — no filter.
 *
 * @template T
 * @param {ReadonlyArray<T & AccountForResolver>} accounts
 * @returns {Array<{ networkKey: string, displayName: string, hueSlug: string,
 *   iconInitials: string, accounts: Array<T & AccountForResolver> }>}
 */
export function groupAccountsByResolvedNetwork(accounts) {
  const groups = new Map();
  for (const a of accounts) {
    const displayName = resolveNetworkName(a);
    const hueSlug = resolveNetworkHue(a);
    const iconInitials = resolveNetworkIconInitials(a);
    // Key by lowercased display name so 'Impact' + 'impact' + 'IMPACT' collapse
    const key = displayName.toLowerCase();
    if (!groups.has(key)) {
      groups.set(key, { networkKey: key, displayName, hueSlug, iconInitials, accounts: [] });
    }
    groups.get(key).accounts.push(a);
  }
  return Array.from(groups.values());
}
