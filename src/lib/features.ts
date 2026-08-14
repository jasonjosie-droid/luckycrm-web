// Gated tools registry — internal, shared tools that are hidden by default from every
// workspace. Access is opt-in: granted per-workspace by SYSTEM (Mastermind) from the
// admin console. KT K1b (2026-08-14 · D63): these are NOT "premium modules for sale"
// — they are internal tools shared across workspaces; the grant just controls WHO may
// use them, not who has paid. KT K1b (D33): +Discovery Schedule → 6 tools.
// Nav gating is two-layer (see nav-data.ts::visibleSectionsForRole): (a) workspace
// must be granted the tool AND (b) session role must be ≥ FOUNDER (D67+D71+D73).
// This module is PURE data + helpers (no server imports) so it is safe to import in
// client components and nav data. Server-side grant lookups live in ./entitlements.

export const GATED_FEATURES = {
  'campaigns.bulk-generator':  { href: '/campaigns/bulk-generator',   label: 'Bulk generator' },
  'metaspy.ads-scanner':       { href: '/ads-scanner',                label: 'Ads Scanner' },
  'metaspy.traffic-analysis':  { href: '/traffic-analysis',           label: 'Traffic Analysis' },
  'metaspy.affiliate-programs':{ href: '/affiliate-programs',         label: 'Affiliate Programs' },
  'metaspy.spy-hub':           { href: '/spy-hub',                    label: 'SpyHub · Radar' },
  'settings.discovery-schedule':{ href: '/settings/discovery-schedule', label: 'Discovery Schedule' },
} as const;

export type FeatureKey = keyof typeof GATED_FEATURES;

export const FEATURE_KEYS = Object.keys(GATED_FEATURES) as FeatureKey[];

// Set of every hidden href — used by nav filtering to strip un-granted items.
export const GATED_HREFS: readonly string[] = FEATURE_KEYS.map((k) => GATED_FEATURES[k].href);

export function isGatedHref(href: string): boolean {
  return (GATED_HREFS as string[]).includes(href);
}

export function isFeatureKey(k: string): k is FeatureKey {
  return Object.prototype.hasOwnProperty.call(GATED_FEATURES, k);
}
