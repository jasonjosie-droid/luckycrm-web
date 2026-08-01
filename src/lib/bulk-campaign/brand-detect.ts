// Brand detection — extractSiteContext + detectBrand + brandFromDomain.
// Port từ LuckyAds lib/campaign-site.js + campaign-template.js. Keep casing (iKKO/JOVS).

const LEGAL_SUFFIX = /\s+(?:Inc|LLC|Ltd|Limited|Corp|Corporation|GmbH|SRL|BV|PLC|Pty|AG|SA|KK)\.?$/i;
const DECORATOR = /\s+(?:Official\s+)?(?:Store|Shop|Website|Site|Online|Software|Platform|Solutions|Studio|Labs|Technologies|Group|Company|Brand|HQ|Media|Digital)$/i;

export type SiteContext = {
  title: string;
  metaDescription: string;
  ogSiteName: string;
  applicationName: string;
  schemaOrgName: string;
  h1: string[];
  h2s: string[];
  textExcerpt: string;
  logoAlt: string;
};

function decode(s: string): string {
  return String(s || '')
    .replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ').trim();
}

export function extractSiteContext(html: string): SiteContext {
  const text = String(html || '');
  const jsonLd: Record<string, unknown>[] = [];
  const jsonRe = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = jsonRe.exec(text))) {
    try { const parsed = JSON.parse(m[1]); if (Array.isArray(parsed)) jsonLd.push(...parsed); else jsonLd.push(parsed); } catch { /* skip */ }
  }
  const orgName = jsonLd.find((o) => /Organization|WebSite/i.test(String(o['@type'])))?.name as string | undefined;
  const productName = jsonLd.find((o) => /Product/i.test(String(o['@type'])))?.name as string | undefined;

  const clean = text.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const title = decode(clean.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '');
  const metaDescription = decode(clean.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i)?.[1] || '');
  const ogSiteName = decode(clean.match(/<meta\s+property=["']og:site_name["']\s+content=["']([^"']+)["']/i)?.[1] || '');
  const applicationName = decode(clean.match(/<meta\s+name=["']application-name["']\s+content=["']([^"']+)["']/i)?.[1] || '');
  const h1: string[] = [];
  const h1re = /<h1[^>]*>([\s\S]*?)<\/h1>/gi;
  while ((m = h1re.exec(clean))) h1.push(decode(m[1].replace(/<[^>]+>/g, ' ')));
  const h2s: string[] = [];
  const h2re = /<h2[^>]*>([\s\S]*?)<\/h2>/gi;
  while ((m = h2re.exec(clean))) h2s.push(decode(m[1].replace(/<[^>]+>/g, ' ')));
  const logoAlt = decode(clean.match(/<img[^>]+class=["'][^"']*logo[^"']*["'][^>]*alt=["']([^"']+)["']/i)?.[1] || '');
  const textExcerpt = clean.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 2000);
  return { title, metaDescription, ogSiteName, applicationName, schemaOrgName: orgName || productName || '', h1, h2s, textExcerpt, logoAlt };
}

function cleanBrand(raw: string): string {
  let b = String(raw || '').trim();
  for (let i = 0; i < 3; i++) {
    const before = b;
    b = b.replace(LEGAL_SUFFIX, '').replace(DECORATOR, '').trim();
    if (b === before) break;
  }
  return b;
}

// Detect brand từ site context với confidence rank.
export function detectBrand(ctx: SiteContext, domain: string): string {
  const candidates = [ctx.schemaOrgName, ctx.ogSiteName, ctx.applicationName, ctx.logoAlt, ctx.title]
    .filter(Boolean)
    .map(cleanBrand)
    .filter(Boolean);
  if (candidates.length) {
    // Take first non-generic
    for (const c of candidates) if (c.length >= 2 && c.length <= 60) return c;
  }
  return brandFromDomain(domain);
}

const MULTIPART_TLD = /\.(co\.uk|com\.au|co\.nz|co\.jp|co\.kr|com\.br|com\.mx|com\.tr|com\.vn|com\.tw|com\.hk|com\.sg|com\.my|com\.ph|com\.ar)$/i;

export function brandFromDomain(domain: string): string {
  let host = String(domain || '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  host = host.replace(MULTIPART_TLD, '');
  const label = host.split('.').filter(Boolean)[0] || '';
  return label.charAt(0).toUpperCase() + label.slice(1);
}
