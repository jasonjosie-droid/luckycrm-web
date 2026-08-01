// Site parser cho bulk campaign — fetch homepage + parse menu → sitelinks (live-check) + brand.
// Port từ LuckyAds lib/campaign-site.js.

import { extractSiteContext, detectBrand, type SiteContext } from './brand-detect';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36';

export type SitelinkCandidate = { url: string; text: string; live: boolean };
export type ParsedSite = {
  url: string | null;
  brand: string;
  brandRaw: string;
  siteContext: SiteContext;
  sitelinks: SitelinkCandidate[];
  refLink?: string;
};

async function fetchHtml(url: string, timeoutMs = 20_000): Promise<string | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal, redirect: 'follow', headers: { 'User-Agent': UA } });
      clearTimeout(timer);
      if (!res.ok) { if (attempt < 2) { await sleep(1000 * (attempt + 1)); continue; } return null; }
      return await res.text();
    } catch {
      clearTimeout(timer);
      if (attempt < 2) { await sleep(1000 * (attempt + 1)); continue; }
      return null;
    }
  }
  return null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function absoluteUrl(base: string, href: string): string | null {
  try { return new URL(href, base).toString(); } catch { return null; }
}

// Extract nav/menu links → sitelinks candidates. Filter: same-host, HTTP-only, short text.
function extractMenu(html: string, baseUrl: string): Array<{ url: string; text: string }> {
  const out: Array<{ url: string; text: string }> = [];
  const seen = new Set<string>();
  // Grep <nav> and <header> areas prioritized, fallback all <a> in first 30k chars
  const navMatch = html.match(/<(nav|header|ul[^>]*class=["'][^"']*(?:menu|nav)[^"']*["'])[\s\S]{0,10000}/i);
  const searchIn = navMatch ? navMatch[0] : html.slice(0, 30_000);
  const re = /<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  const baseHost = (() => { try { return new URL(baseUrl).hostname; } catch { return ''; } })();
  while ((m = re.exec(searchIn))) {
    const href = m[1].trim();
    if (href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) continue;
    const abs = absoluteUrl(baseUrl, href);
    if (!abs) continue;
    let sameHost = false;
    try { sameHost = new URL(abs).hostname === baseHost; } catch { /* skip */ }
    if (!sameHost) continue;
    const text = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text || text.length > 40) continue;
    const key = `${abs}::${text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ url: abs, text });
    if (out.length >= 20) break;
  }
  return out;
}

// Live check — HEAD, fallback GET Range trên 405/403 (nhiều site refuse HEAD).
// Filter chỉ những response rõ ràng 404/410 hoặc network fail. 2xx/3xx/anything else → keep.
async function liveCheckOne(c: { url: string; text: string }): Promise<SitelinkCandidate> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const head = await fetch(c.url, { method: 'HEAD', signal: controller.signal, redirect: 'follow', headers: { 'User-Agent': UA } });
    clearTimeout(timer);
    if (head.status === 404 || head.status === 410) return { ...c, live: false };
    if (head.ok) return { ...c, live: true };
    // HEAD refused (405/403/etc.) → try GET Range 0-1024
    if (head.status === 405 || head.status === 403 || head.status === 501) {
      const ctl2 = new AbortController();
      const timer2 = setTimeout(() => ctl2.abort(), 8000);
      try {
        const get = await fetch(c.url, {
          method: 'GET', signal: ctl2.signal, redirect: 'follow',
          headers: { 'User-Agent': UA, 'Range': 'bytes=0-1024' },
        });
        clearTimeout(timer2);
        return { ...c, live: get.status !== 404 && get.status !== 410 && get.status < 500 };
      } catch {
        clearTimeout(timer2);
        return { ...c, live: false };
      }
    }
    return { ...c, live: false };
  } catch {
    return { ...c, live: false };
  }
}

async function liveCheck(candidates: Array<{ url: string; text: string }>): Promise<SitelinkCandidate[]> {
  const results = await Promise.allSettled(candidates.map(liveCheckOne));
  return results
    .map((r) => (r.status === 'fulfilled' ? r.value : { url: '', text: '', live: false }))
    .filter((c) => c.url && c.live);
}

export function extractRefLink(input: string): { cleanDomain: string; ref: string | null } {
  const m = input.match(/^(https?:\/\/[^?#]+)(\?.*)?$/i);
  if (!m) return { cleanDomain: input.trim(), ref: null };
  const [, base, queryFull] = m;
  const cleanDomain = base.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!queryFull) return { cleanDomain, ref: null };
  const relevant = new URLSearchParams(queryFull.slice(1));
  const refKeys = ['sca_ref', 'code', 'aff', 'ref', 'referrer', 'via', 'aff_id', 'affiliate_id', 'partner'];
  for (const k of refKeys) {
    if (relevant.has(k)) return { cleanDomain, ref: `${k}=${relevant.get(k)}` };
  }
  return { cleanDomain, ref: null };
}

export async function parseSite(rawDomainOrUrl: string): Promise<ParsedSite> {
  const { cleanDomain, ref } = extractRefLink(rawDomainOrUrl);
  const url = `https://${cleanDomain}`;
  const html = await fetchHtml(url);
  if (!html) {
    return {
      url: null,
      brand: cleanDomain.split('.')[0],
      brandRaw: cleanDomain.split('.')[0],
      siteContext: { title: '', metaDescription: '', ogSiteName: '', applicationName: '', schemaOrgName: '', h1: [], h2s: [], textExcerpt: '', logoAlt: '' },
      sitelinks: [],
      refLink: ref || undefined,
    };
  }
  const siteContext = extractSiteContext(html);
  const brand = detectBrand(siteContext, cleanDomain);
  const menu = extractMenu(html, url);
  const sitelinks = menu.length ? await liveCheck(menu) : [];
  return { url, brand, brandRaw: brand, siteContext, sitelinks, refLink: ref || undefined };
}
