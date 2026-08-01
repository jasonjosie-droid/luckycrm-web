// Keyword builder — brand-anchored + safe. Port từ LuckyAds lib/campaign-template.js buildBrandKeywords + keywordSafe.

import { TYPE_DEFAULTS, type CampaignType } from './templates';

// Strip brand token trước khi so negative → brand chứa từ negative không bị bỏ nhầm.
function keywordSafe(keyword: string, brand: string, blockedModifiers: string[]): boolean {
  const kwLower = keyword.toLowerCase().trim();
  const brandLower = brand.toLowerCase().trim();
  // Split into tokens, remove brand tokens
  const brandTokens = new Set(brandLower.split(/\s+/).filter(Boolean));
  const kwTokens = kwLower.split(/\s+/).filter((t) => !brandTokens.has(t));
  // Check remaining tokens against blocked list
  for (const blocked of blockedModifiers) {
    const bl = blocked.toLowerCase();
    if (bl.includes(' ')) {
      // Multi-word: match whole phrase
      if (kwLower.includes(bl)) return false;
    } else {
      // Single word: match as full token
      if (kwTokens.includes(bl)) return false;
    }
  }
  return true;
}

// Brand keyword cores — extract brand token + common variants.
function brandKeywordCores(brand: string, domain: string): string[] {
  const cores = new Set<string>();
  cores.add(brand);
  const domainBase = domain.split('.')[0];
  cores.add(domainBase);
  // Strip common business suffix from domain: macfoxbikes → macfox
  const businessSuffix = /(?:bikes|shop|store|hub|labs|tech|app|ai|io|hq)$/i;
  const stripped = domainBase.replace(businessSuffix, '');
  if (stripped !== domainBase && stripped.length >= 3) cores.add(stripped);
  return [...cores].filter((c) => c.length >= 2);
}

export function buildBrandKeywords(opts: {
  brand: string;
  domain: string;
  swKeywords?: string[];
  aiKeywords?: string[];
  type: CampaignType;
}): string[] {
  const { brand, domain, swKeywords = [], aiKeywords = [], type } = opts;
  const blocked = TYPE_DEFAULTS[type].negativeKeywords;
  const cores = brandKeywordCores(brand, domain).map((c) => c.toLowerCase());
  const brandLower = brand.toLowerCase();

  const out = new Set<string>();
  const add = (kw: string) => {
    const clean = kw.toLowerCase().trim();
    if (!clean) return;
    // Must contain brand (or brand core)
    const hasBrand = cores.some((c) => clean.includes(c));
    if (!hasBrand) return;
    if (!keywordSafe(clean, brandLower, blocked)) return;
    out.add(clean);
  };

  // 0) bare brand first
  out.add(brandLower);
  // 1) SW keyword chứa brand
  for (const kw of swKeywords) add(kw);
  // 2) AI variants
  for (const kw of aiKeywords) add(kw);
  // 3) fallback safe modifier by type
  if (out.size < 3) {
    const safe = type === 'physical' ? ['all products', 'best sellers']
      : type === 'saas' ? ['pricing', 'plans', 'features']
      : type === 'tool' ? ['tool', 'online']
      : type === 'hosting' ? ['hosting', 'pricing']
      : ['products', 'shop'];
    for (const s of safe) add(`${brandLower} ${s}`);
  }

  // Dedupe theo bản có dấu cách (giữ cả "enjoythewood" và "enjoy the wood").
  return [...out].slice(0, 5);
}
