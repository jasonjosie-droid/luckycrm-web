// K-AFFPROFILE-MODEL M1 · 2026-09-13 · D420/D426 · R-M6 closed sidecar (D309)
// Classifies the 27 known network keys from src/lib/parsers/affiliate-network.ts
// as MARKETPLACE (one login shared across all participations of a profile) or
// SELF_HOSTED (each program install = own login; 1-1 account row per
// participation). Sentinel 'self-hosted' = offer has no affiliateNetwork (custom
// self-hosted program not on any platform) — always SELF_HOSTED.
//
// Method: URL-based classification. If registerSlug builds a URL that includes
// the merchant slug placeholder ${s} (per-merchant subdomain / path segment) →
// SELF_HOSTED. Fixed signup URLs (app.<network>.com/signup) → MARKETPLACE.
// Manual overrides captured in decisions (D420/D426) — Jason may override any
// row in a future kỳ; this is a data file, not policy code.
//
// Guard test (kt-affprofile-code.test.mjs) proves:
//   • Every SIGNATURES network in src/lib/parsers/affiliate-network.ts appears
//     in NETWORK_KIND with a decision (MARKETPLACE or SELF_HOSTED).
//   • classifyNetwork returns SELF_HOSTED for unknown keys (fail-safe: the
//     1-1 account row policy is stricter, so opening a participation against an
//     unknown network still creates a distinct row rather than sharing one).

export const MARKETPLACE = 'MARKETPLACE';
export const SELF_HOSTED = 'SELF_HOSTED';

// D426 · classification of the 27 signatures in
// src/lib/parsers/affiliate-network.ts. Sentinel 'self-hosted' covers offers
// with no network at all (custom in-house program).
export const NETWORK_KIND = Object.freeze({
  // Marketplaces — one login per (profile, network) shared across programs.
  Impact: MARKETPLACE,
  'CJ Affiliate': MARKETPLACE,
  ShareASale: MARKETPLACE,
  Awin: MARKETPLACE,
  ClickBank: MARKETPLACE,
  PartnerStack: MARKETPLACE,
  Partnerize: MARKETPLACE,
  AvantLink: MARKETPLACE,
  Cuelinks: MARKETPLACE,
  LemonSqueezy: MARKETPLACE,
  'Shopify Collabs': MARKETPLACE,
  Everflow: MARKETPLACE,
  Affise: MARKETPLACE,
  // Self-hosted platforms — each merchant runs their own subdomain, each
  // participation opens a distinct account.
  UpPromote: SELF_HOSTED,
  GoAffPro: SELF_HOSTED,
  'Tolt.io': SELF_HOSTED,
  FirstPromoter: SELF_HOSTED,
  Rewardful: SELF_HOSTED,
  Tapfiliate: SELF_HOSTED,
  Trackdesk: SELF_HOSTED,
  Refersion: SELF_HOSTED,
  BixGrow: SELF_HOSTED,
  Affiliatly: SELF_HOSTED,
  'Post Affiliate Pro': SELF_HOSTED,
  Reditus: SELF_HOSTED,
  'Social Snowball': SELF_HOSTED,
  'Dub Partners': SELF_HOSTED,
  // Sentinel — custom self-hosted program with no network at all.
  'self-hosted': SELF_HOSTED,
});

/**
 * Classify a networkKey. Unknown keys → SELF_HOSTED (fail-safe: a distinct row
 * is stricter than sharing).
 * @param {string} networkKey
 * @returns {'MARKETPLACE' | 'SELF_HOSTED'}
 */
export function classifyNetwork(networkKey) {
  const kind = NETWORK_KIND[networkKey];
  return kind === MARKETPLACE ? MARKETPLACE : SELF_HOSTED;
}

/**
 * True when a networkKey is on the marketplace list (login shared across
 * participations of the same profile).
 * @param {string} networkKey
 */
export function isMarketplace(networkKey) {
  return NETWORK_KIND[networkKey] === MARKETPLACE;
}

/**
 * True when a networkKey is self-hosted (1-1 row per participation).
 * @param {string} networkKey
 */
export function isSelfHosted(networkKey) {
  return classifyNetwork(networkKey) === SELF_HOSTED;
}

/**
 * All known network keys — for guard tests (E35: no orphan minted tokens).
 * @returns {readonly string[]}
 */
export function knownNetworkKeys() {
  return Object.keys(NETWORK_KIND);
}
