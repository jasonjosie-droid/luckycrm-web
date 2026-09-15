// K-AFFPROFILE-PAGES-V2 · kỳ 3 · α (w-app-a · 2026-09-15) · D441 + Q-84 Finding A
//
// Open-list registry of affiliate-network providers (D309 whitelist pattern).
// Consumers: network-resolver.mjs · POST /api/affiliate-accounts writer guard
// · NetworkTablist (γ) tab-header keying · IdentityHeader (γ) hero-icon hue.
//
// Adding a provider = one row here. Providers unlisted collapse to
// `<projectCode> (self-hosted)` display fallback in resolveNetworkName —
// registry stays authoritative and grep-able. Seed set matches the 7 network
// hues declared at globals.css `--aac-net-*` (Canvas 2 v3 spec:55-61).
//
// D077 · D148: this module never mentions route slugs and is server/client
// safe (pure data · no Prisma · no fetch). Consumer at server route imports
// via `.mjs` extension; consumer at client component imports via bundler
// alias `@/lib/affiliate-account/network-provider-map` (see .d.mts sidecar).

/**
 * @typedef {Object} NetworkProviderEntry
 * @property {string} displayName        - Human-readable network name (Canvas / labels).
 * @property {string} hueSlug            - CSS var slug (matches `--aac-net-<hueSlug>`).
 * @property {string} iconInitials       - 2-char initials for `.aac-tab-icon` fallback.
 */

/**
 * @type {Readonly<Record<string, NetworkProviderEntry>>}
 * Keyed by lowercased networkKey. Seed set = 7 providers matching kỳ 2 canvas hues.
 * Extension policy: new provider = one row here + `--aac-net-<hueSlug>` in globals.css.
 */
export const NETWORK_PROVIDER_MAP = Object.freeze({
  impact:      Object.freeze({ displayName: 'Impact',       hueSlug: 'impact',      iconInitials: 'Im' }),
  cj:          Object.freeze({ displayName: 'CJ Affiliate', hueSlug: 'cj',          iconInitials: 'Cj' }),
  shareasale:  Object.freeze({ displayName: 'ShareASale',   hueSlug: 'shareasale',  iconInitials: 'Sh' }),
  everbee:     Object.freeze({ displayName: 'Everbee',      hueSlug: 'everbee',     iconInitials: 'Ev' }),
  uppromote:   Object.freeze({ displayName: 'UpPromote',    hueSlug: 'uppromote',   iconInitials: 'Up' }),
  rewardful:   Object.freeze({ displayName: 'Rewardful',    hueSlug: 'rewardful',   iconInitials: 'Rw' }),
  goaffpro:    Object.freeze({ displayName: 'GoAffPro',     hueSlug: 'goaffpro',    iconInitials: 'Ga' }),
});

/**
 * ProjectCode prefix → provider key (lowercase). Seed set derived from
 * kỳ 2 self-hosted seed rows. Extension = one row here.
 * @type {Readonly<Record<string, string>>}
 */
export const PROJECT_CODE_PREFIX_TO_PROVIDER = Object.freeze({
  EVER: 'everbee',
  UPPR: 'uppromote',
  RWFL: 'rewardful',
  GAPR: 'goaffpro',
});

/**
 * Derive a network provider DISPLAY NAME from an offer's projectCode.
 * Splits on `-` (kỳ 2 code convention `<PREFIX>-<slug>` per D414/D418) and
 * looks up prefix in the projectCode → provider map. Unknown prefix falls
 * back to `<PREFIX> (self-hosted)`.
 *
 * @param {string | null | undefined} projectCode - e.g. "EVER-blotato.com"
 * @returns {string} Display name (never empty string; never null)
 */
export function deriveNetworkFromProjectCode(projectCode) {
  if (!projectCode || typeof projectCode !== 'string') return 'self-hosted (unknown)';
  const prefix = projectCode.split('-')[0]?.toUpperCase();
  if (!prefix) return 'self-hosted (unknown)';
  const key = PROJECT_CODE_PREFIX_TO_PROVIDER[prefix];
  const entry = key ? NETWORK_PROVIDER_MAP[key] : null;
  return entry ? entry.displayName : `${prefix} (self-hosted)`;
}

/**
 * Return the canonical networkKey (lowercased slug for the account row) for
 * a given self-hosted offer's projectCode. Used by the POST /api/affiliate-
 * accounts writer guard to auto-set networkKey when caller supplies
 * selfHostedOfferId without networkKey.
 *
 * Unknown prefix → returns the LOWERCASED PREFIX itself as a best-effort
 * networkKey (so writer never fails at seed time; resolver still reads
 * correctly at display time).
 *
 * @param {string | null | undefined} projectCode
 * @returns {string} lowercased networkKey (never empty; never null)
 */
export function deriveNetworkKeyFromProjectCode(projectCode) {
  if (!projectCode || typeof projectCode !== 'string') return 'self-hosted';
  const prefix = projectCode.split('-')[0]?.toUpperCase();
  if (!prefix) return 'self-hosted';
  const key = PROJECT_CODE_PREFIX_TO_PROVIDER[prefix];
  return key ?? prefix.toLowerCase();
}

/**
 * True when `key` is a known-good networkKey (present in the registry).
 * Used by writer guard to REJECT literal `'self-hosted'` writes at POST time.
 *
 * @param {unknown} key
 * @returns {boolean}
 */
export function isKnownNetworkKey(key) {
  if (typeof key !== 'string' || !key.length) return false;
  if (key === 'self-hosted') return false; // pseudo-network placeholder · never valid
  return key.toLowerCase() in NETWORK_PROVIDER_MAP;
}

/**
 * Return the hueSlug for a networkKey, or the fallback `'accent'` when
 * unknown. Consumer: γ NetworkTablist tab-icon `[data-net="<hueSlug>"]`.
 *
 * @param {string | null | undefined} networkKey
 * @returns {string} hueSlug (never empty)
 */
export function hueSlugForNetworkKey(networkKey) {
  if (typeof networkKey !== 'string' || !networkKey.length) return 'accent';
  const entry = NETWORK_PROVIDER_MAP[networkKey.toLowerCase()];
  return entry?.hueSlug ?? 'accent';
}

/**
 * Return the icon initials for a networkKey (2 chars). Fallback: first 2
 * chars of networkKey uppercased.
 *
 * @param {string | null | undefined} networkKey
 * @returns {string}
 */
export function iconInitialsForNetworkKey(networkKey) {
  if (typeof networkKey !== 'string' || !networkKey.length) return '??';
  const entry = NETWORK_PROVIDER_MAP[networkKey.toLowerCase()];
  if (entry) return entry.iconInitials;
  return networkKey.slice(0, 2).toUpperCase();
}
