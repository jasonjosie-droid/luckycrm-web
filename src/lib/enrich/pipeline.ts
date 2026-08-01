// Auto-enrich pipeline (P6) — parallel SimilarWeb + affiliate detect + policy parse + trend.
// Cache TrafficSnapshot 24h TTL. Time = max of 3 async ops.

import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { fetchSimilarwebFree } from './similarweb';
import { computeTrend } from './trend';
import { probeAffiliatePath } from '../parsers/site-fetch';
import { detectAffiliateNetwork } from '../parsers/affiliate-network';
import { parseAffiliatePolicy, type PolicyResult } from '../parsers/affiliate-policy';

const SUCCESS_TTL_MS = 24 * 60 * 60 * 1000;
const EMPTY_TTL_MS = 10 * 60 * 1000;
const ERROR_TTL_MS = 60 * 1000;

export type EnrichResult = {
  domain: string;
  similarweb?: { visits: number | null; category: string | null; trend: string; growth: number };
  network?: { name: string | null; signals: unknown };
  policy?: PolicyResult;
  affiliatePageUrl?: string;
  cached: boolean;
  fetchedAt: string;
};

async function getCachedTraffic(domain: string) {
  const cached = await prisma.trafficSnapshot.findUnique({ where: { id: `similarweb-free::${domain}::latest` } });
  if (cached && cached.expiresAt.getTime() > Date.now()) return cached;
  return null;
}

async function fetchAndCacheTraffic(domain: string) {
  const result = await fetchSimilarwebFree(domain);
  const now = new Date();
  const id = `similarweb-free::${domain}::latest`;
  if ('error' in result) {
    await prisma.trafficSnapshot.upsert({
      where: { id },
      create: {
        id, provider: 'similarweb-free', domain, period: 'latest',
        status: 'error', error: result.error,
        fetchedAt: now, expiresAt: new Date(Date.now() + ERROR_TTL_MS),
      },
      update: {
        status: 'error', error: result.error, metrics: Prisma.JsonNull, extended: Prisma.JsonNull, trend: null,
        fetchedAt: now, expiresAt: new Date(Date.now() + ERROR_TTL_MS),
      },
    });
    return null;
  }
  const trendResult = computeTrend(result.extended.monthlyTrend);
  const empty = !result.metrics.monthlyVisits;
  const record = {
    id, provider: 'similarweb-free', domain, period: 'latest',
    metrics: result.metrics as unknown as Prisma.InputJsonValue,
    extended: result.extended as unknown as Prisma.InputJsonValue,
    trend: trendResult.trend,
    status: empty ? 'empty' : 'success',
    error: null,
    fetchedAt: now,
    expiresAt: new Date(Date.now() + (empty ? EMPTY_TTL_MS : SUCCESS_TTL_MS)),
  };
  await prisma.trafficSnapshot.upsert({
    where: { id },
    create: record,
    update: { ...record, id: undefined },
  });
  return { metrics: result.metrics, extended: result.extended, trend: trendResult };
}

export async function enrichDomain(domain: string): Promise<EnrichResult> {
  const normalized = domain.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  const cachedTraffic = await getCachedTraffic(normalized);
  const trafficPromise = cachedTraffic
    ? Promise.resolve({
        metrics: cachedTraffic.metrics as { monthlyVisits?: number; category?: string } | null,
        trend: { trend: (cachedTraffic.trend || 'Insufficient') as string, growth: 0 },
      })
    : fetchAndCacheTraffic(normalized).then((r) => r ? { metrics: r.metrics, trend: r.trend } : null);

  const affiliatePromise = probeAffiliatePath(normalized).then((page) => {
    if (!page.url) return { affiliatePageUrl: undefined, network: null, policy: null };
    const network = detectAffiliateNetwork({
      html: page.html, url: page.url,
      anchors: page.anchors, scripts: page.scripts,
    });
    const policy = parseAffiliatePolicy(page.text);
    return { affiliatePageUrl: page.url, network, policy };
  });

  const [trafficR, affiliateR] = await Promise.allSettled([trafficPromise, affiliatePromise]);

  const out: EnrichResult = {
    domain: normalized,
    cached: !!cachedTraffic,
    fetchedAt: new Date().toISOString(),
  };

  if (trafficR.status === 'fulfilled' && trafficR.value) {
    const m = trafficR.value.metrics as { monthlyVisits?: number | null; category?: string | null } | null;
    out.similarweb = {
      visits: m?.monthlyVisits ?? null,
      category: m?.category ?? null,
      trend: trafficR.value.trend?.trend || 'Insufficient',
      growth: trafficR.value.trend?.growth || 0,
    };
  }
  if (affiliateR.status === 'fulfilled') {
    out.affiliatePageUrl = affiliateR.value.affiliatePageUrl;
    if (affiliateR.value.network) out.network = { name: affiliateR.value.network.network, signals: affiliateR.value.network.signals };
    if (affiliateR.value.policy) out.policy = affiliateR.value.policy;
  }
  return out;
}
