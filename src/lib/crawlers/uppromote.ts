// UpPromote Marketplace crawler — port từ cybercoms-crawler v2.1.0 uppromote.js.
// Auth: Bearer token trong `options.query.token` (lấy manual từ F12 Network trên marketplace.uppromote.com).
// P10 simplified: token nhập tay trong LKCRM (Settings), KHÔNG bridge từ LPP extension (approved 2026-08-01).
// 2 mode: "all-offers" (~9k) hoặc "new-offers" (~350).

import type { CrawlerModule, CrawlerOptions, OnProgress, PartialProgram } from './types';
import { safeHttpUrl } from '../url-safety';

const API = {
  'new-offers': {
    data: 'https://mkp-api.uppromote.com/api/v1/marketplace-offer/new-offers/datatable/data',
    total: 'https://mkp-api.uppromote.com/api/v1/marketplace-offer/new-offers/datatable/total',
    tab: 'new-offers',
  },
  'all-offers': {
    data: 'https://mkp-api.uppromote.com/api/v1/marketplace-offer/find-offer/datatable/data',
    total: 'https://mkp-api.uppromote.com/api/v1/marketplace-offer/find-offer/datatable/total',
    tab: 'all-offers',
  },
} as const;

const PAGE_SIZE = 100;
const DELAY_MS = 800;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type UpOffer = {
  id?: string | number;
  name?: string;
  subdomain?: string;
  user_domain?: { subdomain?: string };
  shop_info?: { name?: string };
  myshopify_domain?: string;
  apply_url?: string;
  description?: string;
  commission?: string;
  commission_type?: number;   // 1=flat, 2=percentage
  commission_amount?: number | string;
  cookie?: number;
  m_setting_cookie?: number;
  merchant_setting?: { cookie?: number };
  p_setting_cookie?: number;
  currency?: string;
  symbol_currency?: string;
  categories?: string;
  total_order_last_seven_day?: number;
  total_order_last_30_day?: number;
  analytic?: { total_order_last_seven_day?: number };
  offer_score?: number;
  recommend_score?: number;
  payout_rate?: string;
  approval_rate?: number;
  payout_period?: string;
  auto_active_affiliate?: number;
  programs_name?: string;
  program?: { name?: string };
  logo?: string;
};

function normalizeToken(raw: string): string {
  return String(raw || '').trim().replace(/^Bearer\s+/i, '');
}

async function fetchWithHeaders(url: string, token: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'Origin': 'https://marketplace.uppromote.com',
        'Referer': 'https://marketplace.uppromote.com/',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function normalize(o: UpOffer): PartialProgram {
  const commType = o.commission_type === 2 ? 'percentage' : o.commission_type === 1 ? 'flat' : '';
  const commAmt = o.commission_amount != null
    ? (commType === 'percentage' ? `${o.commission_amount}%` : `$${o.commission_amount}`)
    : '';
  const cookie = o.cookie || o.m_setting_cookie || o.merchant_setting?.cookie || o.p_setting_cookie || 0;
  // C10 fix: apply_url is untrusted external input. Strip to /register prefix
  // when the pattern matches, then scheme-check with safeHttpUrl before persist —
  // never write a non-http(s) URL to the DB (would ship straight into an <a href>).
  let signupUrl = safeHttpUrl(o.apply_url) || '';
  if (signupUrl) {
    const match = signupUrl.match(/^(https?:\/\/[^?]+\/register)/);
    if (match) signupUrl = match[1];
  }
  const externalId = String(o.id || o.subdomain || signupUrl || '');
  return {
    platform: 'uppromote',
    externalId,
    name: o.name || o.shop_info?.name || '',
    domain: o.myshopify_domain || '',
    signupUrl,
    logoUrl: o.logo ? (o.logo.startsWith('http') ? o.logo : `https://mkp-api.uppromote.com/${o.logo}`) : '',
    description: (o.description || '').replace(/<[^>]+>/g, '').slice(0, 300),
    commission: o.commission || commAmt,
    commissionType: commType,
    cookieDuration: cookie ? `${cookie}d` : '',
    currency: o.currency || o.symbol_currency || '',
    category: o.categories || '',
    status: 'active',
    autoApprove: o.auto_active_affiliate === 1,
    extra: {
      ordersLast7d: o.total_order_last_seven_day || o.analytic?.total_order_last_seven_day || 0,
      ordersLast30d: o.total_order_last_30_day || 0,
      offerScore: o.offer_score || 0,
      recommendScore: o.recommend_score || 0,
      payoutRate: o.payout_rate || 'No data',
      approvalRate: o.approval_rate || 0,
      payoutPeriod: o.payout_period || '',
      programName: o.programs_name || o.program?.name || '',
    },
  };
}

export async function runUppromoteCrawler(onProgress: OnProgress, options: CrawlerOptions): Promise<PartialProgram[]> {
  const abortSignal = options.abortSignal;
  const log = (msg: string) => onProgress({ type: 'status', message: msg });
  const query = (options.query || {}) as { token?: string; mode?: 'all-offers' | 'new-offers' };
  let token = normalizeToken(query.token || '');
  const mode = query.mode || 'all-offers';
  const api = API[mode] || API['all-offers'];

  // Fallback: đọc active token từ CrawlerToken table (P10) nếu không truyền query param.
  if (!token) {
    const { getActiveToken } = await import('./tokens/token-store');
    const stored = await getActiveToken('uppromote');
    if (stored) token = normalizeToken(stored);
  }

  if (!token) throw new Error('UpPromote Bearer token required (add trong /settings/crawler-tokens hoặc query param `token`).');

  log(`Step 1/2: Getting total (${mode})…`);
  const totalUrl = `${api.total}?page=1&per_page=${PAGE_SIZE}&keyword=&sort=&tab%5B0%5D=${api.tab}&pathPage=%2Foffers%2Ffind-offers&mobile=false`;
  const tRes = await fetchWithHeaders(totalUrl, token);
  if ([401, 403].includes(tRes.status)) throw new Error('UpPromote token expired or invalid.');
  const tJson = await tRes.json();
  if (tJson.status !== 200) throw new Error(`UpPromote total error: status=${tJson.status}`);
  const totalAvail = Number(tJson.data || 0);
  const userLimit = options.limit && options.limit > 0 ? options.limit : 0;
  const total = userLimit > 0 ? Math.min(userLimit, totalAvail) : totalAvail;
  log(`UpPromote ${mode}: ${totalAvail.toLocaleString()} offers. Crawling: ${total.toLocaleString()}.`);
  onProgress({ type: 'progress', phase: 'discover', found: total });
  if (total === 0) return [];

  const totalPages = Math.ceil(total / PAGE_SIZE);
  log(`Step 2/2: Fetching ${totalPages} pages…`);
  const results: PartialProgram[] = [];
  let errors = 0;
  for (let page = 1; page <= totalPages; page++) {
    if (abortSignal?.aborted) { log('Cancelled'); break; }
    try {
      const url = `${api.data}?page=${page}&per_page=${PAGE_SIZE}&keyword=&sort_by=most_relevant&sort=&tab%5B0%5D=${api.tab}&pathPage=%2Foffers%2Ffind-offers&mobile=false`;
      const res = await fetchWithHeaders(url, token);
      if ([401, 403].includes(res.status)) throw new Error('UpPromote token expired mid-crawl.');
      const json = await res.json();
      if (json.status !== 200 || !json.data?.data) {
        errors++;
        log(`  Page ${page} error (status ${json.status})`);
        continue;
      }
      for (const o of json.data.data as UpOffer[]) {
        const norm = normalize(o);
        if (!norm.externalId) continue;
        results.push(norm);
        onProgress({ type: 'program', data: norm });
        if (userLimit > 0 && results.length >= userLimit) break;
      }
      onProgress({
        type: 'progress', phase: 'scrape',
        done: results.length, total,
        percent: Math.round((results.length / total) * 100),
        found: results.length,
      });
      if (userLimit > 0 && results.length >= userLimit) break;
      if (page < totalPages) await sleep(DELAY_MS);
    } catch (err) {
      errors++;
      log(`  Page ${page} error: ${(err as Error).message}`);
    }
  }

  log(`Done. ${results.length.toLocaleString()} offers. ${errors} errors.`);
  return results;
}

export const uppromoteCrawler: CrawlerModule = {
  platform: 'uppromote',
  displayName: 'UpPromote',
  needsAuth: true,
  needsProxy: false,
  run: runUppromoteCrawler,
};
