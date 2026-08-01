// GoAffPro crawler — public API `api-server-3.goaffpro.com`, không cần auth.
// Port từ cybercoms-crawler v2.1.0 goaffpro.js. Pagination 100/page.

import type { CrawlerModule, CrawlerOptions, OnProgress, PartialProgram } from './types';

const API_BASE = 'https://api-server-3.goaffpro.com/v1/public/sites';
const PAGE_SIZE = 100;
const DELAY_MS = 500;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type GoaffproStore = {
  id?: string;
  name?: string;
  affiliatePortal?: string;
  website?: string;
  currency?: string;
  logo?: string;
  cookieDuration?: number;   // seconds
  areRegistrationsOpen?: number;
  isApprovedAutomatically?: number;
  commission?: { type?: string; amount?: number | string; on?: string };
};

async function fetchPage(offset: number, limit: number): Promise<{ count?: number; stores?: GoaffproStore[] }> {
  const url = `${API_BASE}?keyword=&country=&currency=&category=&limit=${limit}&offset=${offset}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 LKCRM-Crawler',
        'Accept': 'application/json',
        'Origin': 'https://goaffpro.com',
        'Referer': 'https://goaffpro.com/',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function normalize(s: GoaffproStore): PartialProgram {
  const cookieDays = Math.round((s.cookieDuration || 0) / 86400);
  const c = s.commission || {};
  const commission = c.type === 'percentage' ? `${c.amount}%` : c.type === 'flat' ? `$${c.amount}` : '';
  const externalId = String(s.id || '');
  const affPortal = s.affiliatePortal || '';
  return {
    platform: 'goaffpro',
    externalId,
    name: s.name || '',
    domain: affPortal,
    signupUrl: affPortal ? `https://${affPortal.replace(/^https?:\/\//, '')}/create-account` : '',
    logoUrl: s.logo || '',
    commission,
    commissionType: c.type || '',
    cookieDuration: cookieDays ? `${cookieDays}d` : '',
    currency: s.currency || '',
    status: s.areRegistrationsOpen === 1 ? 'active' : 'closed',
    autoApprove: s.isApprovedAutomatically === 1,
    extra: {
      commissionOn: c.on || '',
      registrationOpen: s.areRegistrationsOpen === 1,
      instantAccess: s.isApprovedAutomatically === 1,
    },
  };
}

export async function runGoaffproCrawler(onProgress: OnProgress, options: CrawlerOptions): Promise<PartialProgram[]> {
  const abortSignal = options.abortSignal;
  const log = (msg: string) => onProgress({ type: 'status', message: msg });
  const userLimit = options.limit && options.limit > 0 ? options.limit : 0;

  log('Step 1/2: Checking total stores…');
  const first = await fetchPage(0, 1);
  const totalAvail = first.count || 0;
  const total = userLimit > 0 ? Math.min(userLimit, totalAvail) : totalAvail;
  log(`GoAffPro marketplace: ${totalAvail.toLocaleString()} stores. Crawling: ${total.toLocaleString()}.`);
  onProgress({ type: 'progress', phase: 'discover', found: total });
  if (total === 0) return [];

  const totalPages = Math.ceil(total / PAGE_SIZE);
  log(`Step 2/2: Fetching ${totalPages} pages (${PAGE_SIZE}/page)…`);

  const results: PartialProgram[] = [];
  let errors = 0;
  for (let page = 0; page < totalPages; page++) {
    if (abortSignal?.aborted) { log('Cancelled'); break; }
    const offset = page * PAGE_SIZE;
    const pageLimit = Math.min(PAGE_SIZE, total - results.length);
    try {
      const data = await fetchPage(offset, pageLimit);
      for (const store of data.stores || []) {
        const norm = normalize(store);
        if (!norm.externalId) continue;
        results.push(norm);
        onProgress({ type: 'program', data: norm });
        if (userLimit > 0 && results.length >= userLimit) break;
      }
    } catch (err) {
      errors++;
      log(`  Page ${page + 1} error: ${(err as Error).message}`);
    }
    if (userLimit > 0 && results.length >= userLimit) break;
    const done = Math.min(results.length, total);
    onProgress({
      type: 'progress', phase: 'scrape',
      done, total,
      percent: Math.round((done / total) * 100),
      found: results.length,
    });
    if (page < totalPages - 1) await sleep(DELAY_MS);
  }

  log(`Done. ${results.length.toLocaleString()} stores. ${errors} errors.`);
  return results;
}

export const goaffproCrawler: CrawlerModule = {
  platform: 'goaffpro',
  displayName: 'GoAffPro',
  needsAuth: false,
  needsProxy: false,
  run: runGoaffproCrawler,
};
