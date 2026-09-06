// D367 · Owner detection — port from LuckyAds Extension core.js.
//
// SOURCE  : K:/CBC/CODE/LuckyAds/luckyads-extension/lib/core.js L138-280
// EXT-SHA : a3662b9151ce42443e5a5f8427df0b2bfeca01e4 (v0.32.38)
// P6-02   : pure heuristic + constants straight-port (PORT_FOREIGN_SOURCE
//           exception · citing source + hash per P1-04).
//
// 6 weighted signals (tokenAnchor 50 + fullSimAnchor 45 + jaccard 15/8 +
// imageOrVideo 18 + manyCreatives 10 + longRunning 8). Anchor requirement:
// isOwner is only true when at least one anchor signal (tokenAnchor OR
// fullSimAnchor) fires AND the total score ≥ 70. Without an anchor the
// classifier flags every advertiser bidding on the brand name.

const LEGAL_SUFFIX_PATTERN = /\b(inc|llc|ltd|limited|corp|corporation|co|gmbh|srl|s\.r\.l\.|bv|b\.v\.|plc|pty|ag|oy|ab|pte|sa|s\.a\.|kk|kabushiki\s+kaisha)\.?\b/gi;
const GENERIC_DECORATOR_PATTERN = /\b(official|store|shop|shops|online|website|web|hq|company|brand|group|labs?|studio|technologies|technology|tech|systems?|solutions?|platform|media|digital|global|international|inc|usa|uk|eu|us|holdings?|industries|enterprises?)\b/gi;
const PUNCT_SWEEP = /[®™©.,;:!?"'`()[\]{}]/g;
const MULTIPART_TLDS = /\.(co\.uk|com\.au|co\.nz|co\.jp|co\.kr|com\.br|com\.mx|com\.tr|com\.vn|com\.tw|com\.hk|com\.sg|com\.my|com\.ph|com\.ar|com\.co|com\.pe|com\.ve|com\.do)$/i;
const NON_BRAND_SUBDOMAIN = /^(www|shop|store|en|us|uk|de|fr|es|it|jp|kr|cn|app|m|mobile|blog|help|support|docs?|api|cdn|static|assets)\./i;

export function normalizeBrandName(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replace(PUNCT_SWEEP, ' ')
    .replace(LEGAL_SUFFIX_PATTERN, ' ')
    .replace(GENERIC_DECORATOR_PATTERN, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function domainBrandLabel(domain: string): string {
  let host = String(domain || '').toLowerCase().replace(/\.+$/, '');
  host = host.replace(NON_BRAND_SUBDOMAIN, '');
  host = host.replace(MULTIPART_TLDS, '');
  const labels = host.split('.').filter(Boolean);
  return labels[0] || '';
}

function bigrams(value: string): Set<string> {
  const set = new Set<string>();
  const s = String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
  return set;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const m = a.length, n = b.length;
  let prev = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    const curr = [i];
    for (let j = 1; j <= n; j++) {
      curr[j] = a[i - 1] === b[j - 1] ? prev[j - 1] : Math.min(prev[j - 1], prev[j], curr[j - 1]) + 1;
    }
    prev = curr;
  }
  return prev[n];
}

export function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 0 : 1 - levenshtein(a, b) / max;
}

export type OwnerSignals = {
  isOwner: boolean;
  score: number;
  signals: Record<string, boolean>;
  brandLabel: string;
  cleanedName: string;
  fullSim: number;
  jaccard: number;
  reasons: string[];
};

export function detectOwnerSignals(opts: {
  advertiserName?: string;
  domain?: string;
  formats?: string[];
  creativeCount?: number;
  daysShown?: number;
}): OwnerSignals {
  const brandLabel = domainBrandLabel(opts.domain || '');
  const cleanedName = normalizeBrandName(opts.advertiserName || '');
  const nameCompact = cleanedName.replace(/\s+/g, '');
  const nameTokens = cleanedName.split(/\s+/).filter((w) => w.length >= 2);
  if (!brandLabel || !nameCompact) {
    return { isOwner: false, score: 0, signals: {}, brandLabel, cleanedName, fullSim: 0, jaccard: 0, reasons: ['empty-input'] };
  }
  const tokenAnchor = nameTokens.some((tok) => {
    if (tok.length < 3) return false;
    if (tok === brandLabel) return true;
    if (tok.length >= 4 && brandLabel.includes(tok)) return true;
    if (brandLabel.length >= 4 && tok.includes(brandLabel)) return true;
    return false;
  });
  const fullSim = similarity(nameCompact, brandLabel);
  const fullSimAnchor = fullSim >= 0.85 && nameCompact.length >= 3 && brandLabel.length >= 3;
  const bgA = bigrams(brandLabel);
  const bgB = bigrams(nameCompact);
  let jaccard = 0;
  if (bgA.size && bgB.size) {
    const inter = [...bgA].filter((b) => bgB.has(b)).length;
    const denom = bgA.size + bgB.size - inter;
    jaccard = denom > 0 ? inter / denom : 0;
  }
  const formats = opts.formats || [];
  const hasImageOrVideo = formats.some((f) => /^(IMAGE|VIDEO|image|video)$/i.test(f));
  const manyCreatives = (opts.creativeCount || 0) >= 4;
  const longRunning = (opts.daysShown || 0) >= 14;
  const signals: Record<string, boolean> = {};
  let score = 0;
  if (tokenAnchor) { score += 50; signals.tokenAnchor = true; }
  if (fullSimAnchor) { score += 45; signals.fullSimAnchor = true; }
  if (jaccard >= 0.55) { score += 15; signals.jaccardStrong = true; }
  else if (jaccard >= 0.40) { score += 8; signals.jaccardWeak = true; }
  if (hasImageOrVideo) { score += 18; signals.imageOrVideo = true; }
  if (manyCreatives) { score += 10; signals.manyCreatives = true; }
  if (longRunning) { score += 8; signals.longRunning = true; }
  const anchored = tokenAnchor || fullSimAnchor;
  const isOwner = anchored && score >= 70;
  return { isOwner, score, signals, brandLabel, cleanedName, fullSim, jaccard, reasons: Object.keys(signals) };
}

// Boolean detector · signature-compatible with the Extension callers
// (advertiserName, domain, formats) plus optional opts for the count/days
// signals. Preferred entry point for callers that only need the flag.
export function detectOwner(
  advertiserName?: string,
  domain?: string,
  formats?: string[],
  opts: { creativeCount?: number; daysShown?: number } = {},
): boolean {
  return detectOwnerSignals({
    advertiserName, domain, formats,
    creativeCount: opts.creativeCount, daysShown: opts.daysShown,
  }).isOwner;
}

// D367 · default thresholds ported from Extension DEFAULT_SETTINGS
// (core.js L1-28). Applied when the UI Filters panel has not overridden them.
export const DEFAULT_THRESHOLDS = {
  winnerDays: 100,
  vipAds: 10,
  vipDays: 30,
  vipMinActiveAdvertisers: 2,
} as const;
