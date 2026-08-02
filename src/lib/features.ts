// Feature entitlements registry — premium modules that are hidden by default from
// every workspace. Access is opt-in: granted per-workspace from the admin console.
// This module is PURE data + helpers (no server imports) so it is safe to import in
// client components and nav data. Server-side grant lookups live in ./entitlements.

export const GATED_FEATURES = {
  'campaigns.bulk-generator': { href: '/campaigns/bulk-generator', label: 'Bulk generator' },
  'metaspy.ads-scanner':       { href: '/ads-scanner',            label: 'Ads Scanner' },
  'metaspy.traffic-analysis':  { href: '/traffic-analysis',       label: 'Traffic Analysis' },
  'metaspy.affiliate-programs':{ href: '/affiliate-programs',     label: 'Affiliate Programs' },
  'metaspy.spy-hub':           { href: '/spy-hub',                label: 'SpyHub · Radar' },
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
