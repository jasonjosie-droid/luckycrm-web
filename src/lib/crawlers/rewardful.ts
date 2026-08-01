// Rewardful crawler — port từ cybercoms-crawler v2.1.0 rewardful.js + luckyads-backend affiliate-crawlers.js.
// Flow: discover subdomain (3 CT source + seed) → concurrent scrape signup page → regex parse fields.
// Zero-dep HTML parse (regex-only, đủ cho signup page schema đơn giản).

import { discoverRewardfulSubdomains } from './discovery';
import { REWARDFUL_SEED_SUBDOMAINS } from './seed-lists';
import type { CrawlerModule, CrawlerOptions, OnProgress, PartialProgram } from './types';

const CONCURRENCY = 8;
const BATCH_DELAY_MS = 800;
const REQUEST_TIMEOUT_MS = 15000;

// ── Helpers ─────────────────────────────────────────────────────────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTitle(html: string): string {
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const h2 = html.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)?.[1];
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  return stripHtml(h1 || h2 || title || '');
}

function extractDescription(html: string): string {
  const metaDesc = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i)?.[1];
  return metaDesc ? stripHtml(metaDesc) : '';
}

function extractCommission(bodyText: string): string {
  const patterns: RegExp[] = [
    /(\d+(?:\.\d+)?)\s*%\s*(?:commission|recurring|one[- ]time)/i,
    /(?:commission|earn|receive|get)\s*(?:of\s*)?(?:a\s*)?(\d+(?:\.\d+)?)\s*%/i,
    /(\$\d+(?:\.\d+)?)\s*(?:commission|per|for each|per new)/i,
    /(?:commission|earn|receive)\s*(?:of\s*)?(\$\d+(?:\.\d+)?)/i,
    /(\d+(?:\.\d+)?)\s*%/,
  ];
  for (const p of patterns) {
    const m = bodyText.match(p);
    if (m) {
      if (m[0].includes('$')) return m[1] || m[0];
      const pct = m[1] || m[0];
      return pct.includes('%') ? pct : pct + '%';
    }
  }
  return '';
}

function cleanName(name: string, subdomain: string): string {
  return name
    .replace(/\s*\|\s*(sign\s*up|affiliate).*/i, '')
    .replace(/\s*(sign\s*up|affiliate\s*program)\s*$/i, '')
    .trim() || subdomain;
}

async function fetchWithTimeout(url: string, ms = REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

// ── Scrape 1 program ─────────────────────────────────────────────────────────

async function scrapeProgram(subdomain: string): Promise<PartialProgram | null> {
  const signupUrl = `https://${subdomain}.getrewardful.com/signup`;
  try {
    const res = await fetchWithTimeout(signupUrl);
    if (!res.ok) {
      if (res.status === 404 || res.status === 410) {
        return baseProgram(subdomain, { status: 'inactive' });
      }
      return null;
    }
    const html = await res.text();
    const bodyText = stripHtml(html);
    if (/no longer active|program is inactive/i.test(bodyText)) {
      return baseProgram(subdomain, { status: 'inactive' });
    }
    const rawName = extractTitle(html) || subdomain;
    const description = extractDescription(html).slice(0, 500);
    const commission = extractCommission(bodyText);
    let commissionType = '';
    if (/recurring|lifetime|all payments?|every payment|on all/i.test(bodyText)) commissionType = 'recurring';
    else if (/one[- ]?time|per sale|per new|flat fee|per referral/i.test(bodyText)) commissionType = 'one-time';
    const cookieMatch = bodyText.match(/(\d+)\s*(?:day|days)\s*cookie/i)
      || bodyText.match(/cookie[^.]*?(\d+)\s*days?/i);
    const cookieDuration = cookieMatch ? `${cookieMatch[1]}d` : '';
    const durationMatch = bodyText.match(/(?:for|within)\s*(?:the\s*first\s*)?(\d+)\s*months?/i);
    const commissionDur = durationMatch ? `${durationMatch[1]} months` : '';
    return baseProgram(subdomain, {
      name: cleanName(rawName, subdomain),
      description,
      commission,
      commissionType,
      cookieDuration,
      commissionDur,
      status: 'active',
    });
  } catch {
    return null;
  }
}

function baseProgram(subdomain: string, extra: Partial<PartialProgram> = {}): PartialProgram {
  return {
    platform: 'rewardful',
    externalId: subdomain,
    name: extra.name || subdomain,
    domain: `${subdomain}.getrewardful.com`,
    signupUrl: `https://${subdomain}.getrewardful.com/signup`,
    description: extra.description || '',
    commission: extra.commission || '',
    commissionType: extra.commissionType || '',
    cookieDuration: extra.cookieDuration || '',
    commissionDur: extra.commissionDur || '',
    status: extra.status || 'unknown',
  };
}

// ── Public API ──────────────────────────────────────────────────────────────

export async function runRewardfulCrawler(onProgress: OnProgress, options: CrawlerOptions): Promise<PartialProgram[]> {
  const abortSignal = options.abortSignal;
  const log = (msg: string) => onProgress({ type: 'status', message: msg });

  // Step 1: Discovery
  log('Step 1/3: Discovering subdomains…');
  const { subdomains, sources } = await discoverRewardfulSubdomains(
    REWARDFUL_SEED_SUBDOMAINS,
    (level, message) => onProgress({ type: 'status', message: `[${level}] ${message}` }),
  );
  log(`Sources: crt.sh=${sources.crt} | CertSpotter=${sources.certspotter} | HackerTarget=${sources.hackertarget} | Seed=${REWARDFUL_SEED_SUBDOMAINS.length}`);
  log(`Total unique: ${subdomains.length} subdomains`);
  onProgress({ type: 'progress', phase: 'discover', found: subdomains.length });

  const limit = options.limit && options.limit > 0 ? Math.min(options.limit, subdomains.length) : subdomains.length;
  const targets = subdomains.slice(0, limit);

  // Step 2: Concurrent scrape
  log(`Step 2/3: Scraping ${targets.length} programs (${CONCURRENCY} concurrent)…`);
  const results: PartialProgram[] = [];
  const batches = chunk(targets, CONCURRENCY);
  for (let i = 0; i < batches.length; i++) {
    if (abortSignal?.aborted) { log('Cancelled'); break; }
    const settled = await Promise.allSettled(batches[i].map((s) => scrapeProgram(s)));
    for (const s of settled) {
      if (s.status === 'fulfilled' && s.value) {
        results.push(s.value);
        onProgress({ type: 'program', data: s.value });
      }
    }
    const done = Math.min((i + 1) * CONCURRENCY, targets.length);
    onProgress({
      type: 'progress', phase: 'scrape',
      done, total: targets.length,
      percent: Math.round((done / targets.length) * 100),
      found: results.length,
    });
    if (i < batches.length - 1) await sleep(BATCH_DELAY_MS);
  }

  // Step 3: Sort (active first, recurring first, then name)
  log('Step 3/3: Sorting…');
  results.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
    if (a.commissionType !== b.commissionType) return a.commissionType === 'recurring' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return results;
}

export const rewardfulCrawler: CrawlerModule = {
  platform: 'rewardful',
  displayName: 'Rewardful',
  needsAuth: false,
  needsProxy: false,
  run: runRewardfulCrawler,
};
