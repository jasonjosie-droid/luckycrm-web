// K-TRAFFIC-V2-α · D385/D389 (2026-09-11) — pipeline consume registry thay similarweb-free hardcode.
// Cache id template GIỮ '{provider}::{domain}::{period}' (schema.prisma line 2132).
// affiliate detect + policy parse branch GIỮ y nguyên (γ consumer).

import { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { getProvider } from './registry';
import type { EnrichmentProviderId } from './providers.mjs';
import { ProviderError, type TrafficScope, type NormalizedResult } from './provider';
import { computeTrend } from './trend';
import { normalizeDomain as canonicalNormalizeDomain } from '../domain-normalize.mjs';
import { probeAffiliatePath } from '../parsers/site-fetch';
import { detectAffiliateNetwork } from '../parsers/affiliate-network';
import { parseAffiliatePolicy, type PolicyResult } from '../parsers/affiliate-policy';

const SUCCESS_TTL_MS = 24 * 60 * 60 * 1000;
const EMPTY_TTL_MS = 10 * 60 * 1000;
const ERROR_TTL_MS = 60 * 1000;

const DEFAULT_PROVIDER_ID: EnrichmentProviderId = 'sitedata-goany';

export interface EnrichDomainOptions {
  providerId?: EnrichmentProviderId;      // default 'sitedata-goany'
  apiKey?: string;                         // required if providerId present · caller resolve
  scope?: TrafficScope;                    // default 'traffic'
  signal?: AbortSignal;
}

export type EnrichResult = {
  domain: string;
  provider: EnrichmentProviderId;
  traffic?: {
    visits: number | null;
    category: string | null;
    trend: string;
    growth: number;
    domainRating: number | null;
    backlinkCount: number | null;
  };
  network?: { name: string | null; signals: unknown };
  policy?: PolicyResult;
  affiliatePageUrl?: string;
  cached: boolean;
  fetchedAt: string;
};

async function getCachedTraffic(domain: string, providerId: EnrichmentProviderId) {
  const cached = await prisma.trafficSnapshot.findUnique({
    where: { id: `${providerId}::${domain}::latest` },
  });
  if (cached && cached.expiresAt.getTime() > Date.now()) return cached;
  return null;
}

async function fetchAndCacheTraffic(
  domain: string,
  providerId: EnrichmentProviderId,
  apiKey: string,
  scope: TrafficScope,
  signal?: AbortSignal,
): Promise<NormalizedResult | null> {
  const now = new Date();
  const id = `${providerId}::${domain}::latest`;
  const provider = getProvider(providerId);
  try {
    const result = await provider.fetch({ domain, apiKey, scope, signal });
    const empty = !result.metrics.monthlyVisits;
    const record = {
      id,
      provider: providerId,
      domain,
      period: 'latest',
      metrics: result.metrics as unknown as Prisma.InputJsonValue,
      extended: result.extended as unknown as Prisma.InputJsonValue,
      trend: result.trend.trend,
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
    return result;
  } catch (err) {
    const message = err instanceof ProviderError ? `${err.code}:${err.message}` : (err as Error).message;
    await prisma.trafficSnapshot.upsert({
      where: { id },
      create: {
        id, provider: providerId, domain, period: 'latest',
        status: 'error', error: message,
        fetchedAt: now, expiresAt: new Date(Date.now() + ERROR_TTL_MS),
      },
      update: {
        status: 'error', error: message, metrics: Prisma.JsonNull, extended: Prisma.JsonNull, trend: null,
        fetchedAt: now, expiresAt: new Date(Date.now() + ERROR_TTL_MS),
      },
    });
    throw err;
  }
}

function rehydrateFromCache(cached: {
  metrics: unknown; extended: unknown; trend: string | null;
}): { metrics: NormalizedResult['metrics'] | null; extended: NormalizedResult['extended'] | null; trend: { trend: string; growth: number } } {
  const metrics = (cached.metrics as NormalizedResult['metrics'] | null) ?? null;
  const extended = (cached.extended as NormalizedResult['extended'] | null) ?? null;
  const trendR = computeTrend(extended?.monthlyTrend);
  return {
    metrics,
    extended,
    trend: { trend: cached.trend || trendR.trend, growth: trendR.growth },
  };
}

export async function enrichDomain(
  domain: string,
  opts: EnrichDomainOptions = {},
): Promise<EnrichResult> {
  const providerId: EnrichmentProviderId = opts.providerId ?? DEFAULT_PROVIDER_ID;
  const scope: TrafficScope = opts.scope ?? 'traffic';
  const normalized = canonicalNormalizeDomain(domain) ?? domain.toLowerCase();

  const cachedTraffic = await getCachedTraffic(normalized, providerId);
  const trafficPromise: Promise<{
    metrics: NormalizedResult['metrics'] | null;
    extended: NormalizedResult['extended'] | null;
    trend: { trend: string; growth: number };
  } | null> = cachedTraffic
    ? Promise.resolve(rehydrateFromCache({
        metrics: cachedTraffic.metrics,
        extended: cachedTraffic.extended,
        trend: cachedTraffic.trend,
      }))
    : (opts.apiKey
      ? fetchAndCacheTraffic(normalized, providerId, opts.apiKey, scope, opts.signal).then((r) => r
          ? { metrics: r.metrics, extended: r.extended, trend: { trend: r.trend.trend, growth: r.trend.growth } }
          : null)
      : Promise.resolve(null));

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
    provider: providerId,
    cached: !!cachedTraffic,
    fetchedAt: new Date().toISOString(),
  };

  if (trafficR.status === 'fulfilled' && trafficR.value) {
    const m = trafficR.value.metrics;
    const x = trafficR.value.extended;
    out.traffic = {
      visits: m?.monthlyVisits ?? null,
      category: m?.category ?? null,
      trend: trafficR.value.trend?.trend || 'Insufficient',
      growth: trafficR.value.trend?.growth ?? 0,
      domainRating: x?.domainRating ?? null,
      backlinkCount: x?.backlinkCount ?? null,
    };
  }
  if (affiliateR.status === 'fulfilled') {
    out.affiliatePageUrl = affiliateR.value.affiliatePageUrl;
    if (affiliateR.value.network) {
      out.network = { name: affiliateR.value.network.network, signals: affiliateR.value.network.signals };
    }
    if (affiliateR.value.policy) out.policy = affiliateR.value.policy;
  }
  return out;
}
