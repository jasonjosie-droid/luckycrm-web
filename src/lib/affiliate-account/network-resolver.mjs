// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α (w-app-a · 2026-09-15) · D441 + Q-84 Finding A
//
// Pure display resolver — kind=marketplace reads networkKey verbatim;
// kind=self-hosted derives the network provider display name from the linked
// offer's projectCode. Zero data mutation · runs at display time. Existing
// prod row `id=5` (kỳ 1 M2 seed with literal networkKey='self-hosted') stays
// UNMIGRATED · pre-golive per D079 · resolver reads correctly anyway.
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
 * @property {{ projectCode?: string | null } | null} [selfHostedOffer]
 */

/**
 * Resolve the DISPLAY network name for an AffiliateNetworkAccount row.
 *
 *   kind=self-hosted (selfHostedOfferId != null) → derive from
 *     selfHostedOffer.projectCode via `deriveNetworkFromProjectCode`.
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
 * Marketplace → hueSlug from networkKey · self-hosted → hueSlug from derived
 * provider (via projectCode prefix). Fallback: 'accent'.
 *
 * @param {AccountForResolver} account
 * @returns {string} hueSlug (matches --aac-net-<hueSlug> · never empty)
 */
export function resolveNetworkHue(account) {
  if (!account || typeof account !== 'object') return 'accent';
  if (account.selfHostedOfferId != null) {
    const pc = account.selfHostedOffer?.projectCode ?? null;
    // deriveNetworkFromProjectCode returns display name → lowercase to key
    const disp = deriveNetworkFromProjectCode(pc);
    // For known providers, extract hueSlug via lookup on lowercased display
    const key = disp.toLowerCase().split(' ')[0]; // "CJ Affiliate" → "cj"
    return hueSlugForNetworkKey(key);
  }
  return hueSlugForNetworkKey(account.networkKey);
}

/**
 * Icon initials (2 chars) for a row's network. Used as fallback text inside
 * `.aac-tab-icon` and `.aac-hero-icon` when no image asset available.
 *
 * @param {AccountForResolver} account
 * @returns {string} 2-char initials
 */
export function resolveNetworkIconInitials(account) {
  if (!account || typeof account !== 'object') return '??';
  if (account.selfHostedOfferId != null) {
    const pc = account.selfHostedOffer?.projectCode ?? null;
    const disp = deriveNetworkFromProjectCode(pc);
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
