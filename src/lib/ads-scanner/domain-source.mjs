// K-ADS-SCANNER-UX-EXTRACT · D358 · H12 sidecar — AdCreative.domainSource whitelist.
// Enum đóng cross-domain (crawl vs vision provenance) ⇒ sidecar + guard per D309.
// Luật 8e: KHÔNG có domain-source.ts cùng thư mục.

export const DOMAIN_SOURCES = Object.freeze(['crawl', 'vision-gemini']);

export function isDomainSource(v) {
  return typeof v === 'string' && DOMAIN_SOURCES.includes(v);
}
