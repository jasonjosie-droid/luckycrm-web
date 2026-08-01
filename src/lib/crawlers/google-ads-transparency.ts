// Google Ads Transparency Center crawler — port từ cybercoms google-ads.js.
// Proxy support qua undici ProxyAgent (native trong Node 18+/Next.js). Không cần https-proxy-agent.
// Public RPC, không cần XSRF cho basic query (verified bởi cybercoms production).
// Trả PartialCreative (khác shape với affiliate crawler).

import { ProxyRotator } from './proxy-rotator';
import { detectOwnerSignals } from '../detectors/owner';
import type { CrawlerModule, CrawlerOptions, OnProgress, PartialCreative } from './types';

const SEARCH_CREATIVES = 'https://adstransparency.google.com/anji/_/rpc/SearchService/SearchCreatives?authuser=0';
const PAGE_SIZE = 40;
const BASE_DELAY = 1500;
const MAX_RETRIES = 3;
const BACKOFF_BASE = 4000;
const FORMAT_MAP: Record<number, PartialCreative['format']> = { 1: 'image', 2: 'text', 3: 'video' };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function fmtDate(d: Date): string {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

type Payload = Record<string, unknown>;

function buildPayload(opts: { advertiserId?: string; domain?: string; nextToken?: string | null }): Payload {
  const p: Payload = { '2': PAGE_SIZE, '3': {} as Record<string, unknown>, '7': { '1': 1, '2': 31, '3': 2704 } };
  const p3 = p['3'] as Record<string, unknown>;
  if (opts.advertiserId && opts.advertiserId.startsWith('AR')) {
    p3['12'] = { '1': '', '2': true };
    p3['13'] = { '1': [opts.advertiserId] };
  } else if (opts.domain) {
    const now = new Date();
    p3['6'] = parseInt(fmtDate(new Date(now.getTime() - 365 * 86400000)));
    p3['7'] = parseInt(fmtDate(now));
    p3['12'] = { '1': opts.domain, '2': true };
    p3['14'] = [3];
  }
  if (opts.nextToken) p['8'] = opts.nextToken;
  return p;
}

function safeParse(text: string): Record<string, unknown> | null {
  let c = text;
  if (c.startsWith(")]}'")) c = c.substring(c.indexOf('\n') + 1);
  try { return JSON.parse(c); } catch { try { return JSON.parse(text); } catch { return null; } }
}

type RawAd = {
  '1'?: string;
  '2'?: string;
  '4'?: number;
  '6'?: { '1'?: string | number };
  '7'?: { '1'?: string | number };
  '3'?: { '3'?: { '2'?: string } };
  '12'?: string;
  '13'?: number;
  '14'?: string;
};

function parseAd(raw: RawAd): PartialCreative {
  const firstTs = parseInt(String(raw['6']?.['1'] || '0'));
  const lastTs = parseInt(String(raw['7']?.['1'] || '0'));
  const html = raw['3']?.['3']?.['2'] || '';
  const m = html.match(/src="([^"]+)"/);
  return {
    advertiserId: raw['1'] || '',
    creativeId: raw['2'] || '',
    advertiserName: raw['12'] || '',
    format: FORMAT_MAP[raw['4'] || 0] || 'unknown',
    domain: raw['14'] || '',
    firstShown: firstTs ? new Date(firstTs * 1000).toISOString().split('T')[0] : undefined,
    lastShown: lastTs ? new Date(lastTs * 1000).toISOString().split('T')[0] : undefined,
    daysRunning: raw['13'] || 0,
    imageUrl: m ? m[1] : undefined,
  };
}

async function rpcCall(payload: Payload, proxyUrl: string | null): Promise<Record<string, unknown> | null> {
  const body = `f.req=${encodeURIComponent(JSON.stringify(payload))}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const init: RequestInit & { dispatcher?: unknown } = {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
        'Origin': 'https://adstransparency.google.com',
        'Referer': 'https://adstransparency.google.com/',
        'Accept': '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      body,
    };
    if (proxyUrl) {
      const { ProxyAgent } = await import('undici');
      init.dispatcher = new ProxyAgent(proxyUrl);
    }
    const res = await fetch(SEARCH_CREATIVES, init as RequestInit);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return safeParse(await res.text());
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWithRetry(
  payload: Payload,
  rotator: ProxyRotator,
  log: (msg: string) => void,
): Promise<Record<string, unknown> | null> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const proxy = rotator.next();
    try {
      const result = await rpcCall(payload, proxy);
      if (proxy) rotator.markOk(proxy);
      return result;
    } catch (err) {
      if (proxy) rotator.markFail(proxy);
      const msg = (err as Error).message;
      if (msg.includes('429') && attempt < MAX_RETRIES) {
        const wait = BACKOFF_BASE * Math.pow(2, attempt) + Math.random() * 2000;
        log(`  ⏳ 429 — retry ${attempt + 1}/${MAX_RETRIES} in ${Math.round(wait / 1000)}s${proxy ? ' (switching proxy)' : ''}`);
        await sleep(wait);
      } else if (!msg.includes('429') && attempt < MAX_RETRIES) {
        log(`  ⚠️ ${msg}${proxy ? ' (trying next proxy)' : ''}`);
        await sleep(1000);
      } else {
        throw err;
      }
    }
  }
  throw new Error('Max retries exceeded');
}

export async function runGoogleAdsTcCrawler(
  onProgress: OnProgress,
  options: CrawlerOptions,
): Promise<PartialCreative[]> {
  const abortSignal = options.abortSignal;
  const log = (msg: string) => onProgress({ type: 'status', message: msg });
  const query = (options.query || {}) as { value?: string; type?: 'advertiser_id' | 'domain' };
  if (!query.value) throw new Error('Ads Transparency crawler cần query.value (domain hoặc advertiser_id).');

  const rotator = new ProxyRotator(options.proxies || []);
  log(rotator.count() > 0 ? `Loaded ${rotator.count()} proxies. Rotating per request.` : 'No proxies configured. Using direct connection.');

  let advertiserId = '';
  let searchDomain = '';
  if (query.type === 'advertiser_id') {
    advertiserId = query.value.trim();
    log(`Search by Advertiser ID: ${advertiserId}`);
  } else {
    searchDomain = query.value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    log(`Search by Domain: ${searchDomain}`);
  }

  const maxAds = options.limit && options.limit > 0 ? options.limit : 5000;
  onProgress({ type: 'progress', phase: 'discover', found: 0 });
  const allAds: PartialCreative[] = [];
  let nextToken: string | null = null;
  let page = 0;
  let totalCount = 0;
  let consecutiveErrors = 0;

  while (allAds.length < maxAds) {
    if (abortSignal?.aborted) { log('Cancelled'); break; }
    page++;
    try {
      const payload = buildPayload({ advertiserId, domain: searchDomain, nextToken });
      const data = await fetchWithRetry(payload, rotator, log);
      const rows = (data?.['1'] as RawAd[]) || [];
      if (!rows.length) {
        if (page === 1) log('Không tìm thấy ads.');
        break;
      }
      consecutiveErrors = 0;
      if (page === 1) {
        totalCount = parseInt(String(data?.['4'] || data?.['5'] || '0')) || rows.length;
        log(`Total ads: ${totalCount}`);
      }
      for (const raw of rows) {
        const parsed = parseAd(raw);
        allAds.push(parsed);
        onProgress({ type: 'creative', data: parsed });
        if (allAds.length >= maxAds) break;
      }
      const eff = Math.min(maxAds, totalCount || allAds.length);
      onProgress({
        type: 'progress', phase: 'scrape',
        done: allAds.length, total: eff,
        percent: Math.round((allAds.length / eff) * 100),
        found: allAds.length,
      });
      nextToken = (data?.['2'] as string | undefined) || null;
      if (!nextToken || allAds.length >= maxAds) break;
      log(`  Page ${page}: ${allAds.length}/${totalCount}`);
      await sleep(BASE_DELAY + (page > 10 ? 1000 : 0));
    } catch (err) {
      consecutiveErrors++;
      log(`  Page ${page} error: ${(err as Error).message}`);
      if (consecutiveErrors >= 3) { log('  ❌ 3 errors liên tiếp, dừng.'); break; }
      await sleep(5000);
    }
  }

  allAds.sort((a, b) => (b.daysRunning || 0) - (a.daysRunning || 0));
  log(`Done. ${allAds.length} ads.`);
  return allAds;
}

// Persist creatives + owner detection + upsert AdCreative.
export async function persistAdCreatives(
  creatives: PartialCreative[],
  querySearchDomain?: string,
): Promise<{ total: number; owners: number }> {
  const { prisma } = await import('../db');
  let owners = 0;
  for (const c of creatives) {
    const targetDomain = c.domain || querySearchDomain || '';
    const ownerCheck = detectOwnerSignals({
      advertiserName: c.advertiserName,
      domain: targetDomain,
      formats: [c.format],
      creativeCount: 1,
      daysShown: c.daysRunning,
    });
    if (ownerCheck.isOwner) owners++;
    const id = `${c.advertiserId}::${c.creativeId}`;
    const data = {
      advertiserId: c.advertiserId,
      creativeId: c.creativeId,
      advertiserName: c.advertiserName || null,
      domain: c.domain || null,
      format: c.format,
      firstShown: c.firstShown ? new Date(c.firstShown) : null,
      lastShown: c.lastShown ? new Date(c.lastShown) : null,
      daysRunning: c.daysRunning ?? null,
      imageUrl: c.imageUrl || null,
      isOwner: ownerCheck.isOwner,
      ownerScore: ownerCheck.score,
      ownerSignals: ownerCheck.signals as unknown as object,
    };
    await prisma.adCreative.upsert({
      where: { id },
      create: { id, ...data },
      update: data,
    });
  }
  return { total: creatives.length, owners };
}

export const googleAdsTcCrawler: CrawlerModule = {
  platform: 'google-ads-transparency',
  displayName: 'Google Ads Transparency',
  needsAuth: false,
  needsProxy: true,
  run: runGoogleAdsTcCrawler as CrawlerModule['run'],
};
