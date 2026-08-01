// Site fetch — probe AFFILIATE_PATH_PATTERNS trên 1 domain, trả first live URL + HTML content.
// Zero-dep: regex parse. Timeout 15s per probe. Sequential (không parallel) để tránh burst website.

import { AFFILIATE_PATH_PATTERNS } from './affiliate-network';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36';

export type SiteFetchResult = {
  url: string | null;
  html: string;
  anchors: string[];
  scripts: string[];
  text: string;
};

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAnchors(html: string): string[] {
  const out: string[] = [];
  const re = /<a\b[^>]*\bhref=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}

function extractScripts(html: string): string[] {
  const out: string[] = [];
  const re = /<script\b[^>]*\bsrc=["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}

async function fetchOnce(url: string, timeoutMs = 15000): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'User-Agent': UA, 'Accept': 'text/html,application/xhtml+xml' },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Fetch homepage.
export async function fetchHomepage(domain: string): Promise<SiteFetchResult> {
  const url = `https://${domain.replace(/^https?:\/\//, '').replace(/\/.*$/, '')}`;
  const html = (await fetchOnce(url)) || '';
  return { url: html ? url : null, html, anchors: extractAnchors(html), scripts: extractScripts(html), text: stripHtml(html) };
}

// Probe affiliate paths — return first that responds 2xx + html.
// Total time cap 60s để tránh worst-case 63 × 15s = 15min hang khi site slow.
const PROBE_TOTAL_MS = 60_000;
export async function probeAffiliatePath(domain: string): Promise<SiteFetchResult> {
  const base = `https://${domain.replace(/^https?:\/\//, '').replace(/\/.*$/, '')}`;
  const deadline = Date.now() + PROBE_TOTAL_MS;
  for (const path of AFFILIATE_PATH_PATTERNS) {
    if (Date.now() >= deadline) break;
    const remaining = deadline - Date.now();
    const url = `${base}${path}`;
    const html = await fetchOnce(url, Math.min(15_000, remaining));
    if (!html) continue;
    const text = stripHtml(html);
    if (/\b(affiliate|partner|ambassador|commission|referral)\b/i.test(text)) {
      return { url, html, anchors: extractAnchors(html), scripts: extractScripts(html), text };
    }
  }
  return { url: null, html: '', anchors: [], scripts: [], text: '' };
}
