// K-TRAFFIC-V2-α · D385 (2026-09-11) — TrafficProvider interface (nhà chung ARCH §5).
// Interface đóng: id + fetch(). Adapter riêng ở providers/<name>.ts.
// Consumer γ: import { getProvider } from './registry'; getProvider('sitedata-goany').fetch(...).

import type { EnrichmentProviderId } from './providers.mjs';

export interface TrafficProvider {
  readonly id: EnrichmentProviderId;
  readonly displayName: string;
  /**
   * Fetch normalized traffic data cho 1 domain.
   * @throws ProviderError code union (không dùng plain Error).
   */
  fetch(input: TrafficFetchInput): Promise<NormalizedResult>;
}

export interface TrafficFetchInput {
  domain: string;                                   // đã normalize (lowercase, no scheme, no path)
  apiKey: string;                                   // caller resolve · adapter KHÔNG đọc env trực tiếp
  scope: TrafficScope;
  signal?: AbortSignal;
}

export type TrafficScope = 'traffic' | 'full';       // 'full' = traffic + dr + backlink

export type NormalizedResult = {
  domain: string;
  provider: EnrichmentProviderId;
  metrics: NormalizedMetrics;
  extended: NormalizedExtended;
  trend: NormalizedTrend;
  sources: NormalizedSources;
  fetchedAt: string;                                 // ISO 8601 UTC
  creditSpent: number;                               // sum tất cả sub-call trong scope
};

export type NormalizedMetrics = {
  monthlyVisits: number | null;
  bounceRate: number | null;                         // 0..1
  pagesPerVisit: number | null;
  visitDuration: number | null;                      // seconds
  globalRank: number | null;
  countryRank: number | null;
  category: string | null;
};

export type NormalizedExtended = {
  topCountries: Array<{ code: string; share: number }>;   // ≤6
  topKeywords: Array<{ keyword: string; volume: number | null }>; // ≤5
  monthlyTrend: Record<string, number>;              // "YYYY-MM-01" → visits (ISO first-of-month)
  domainRating: number | null;                       // Ahrefs DR · null khi scope='traffic'
  backlinkCount: number | null;                      // null khi scope='traffic'
  referringDomains: number | null;                   // null khi scope='traffic'
};

export type NormalizedTrend = {
  trend: 'Uptrend' | 'Neutral' | 'Downtrend' | 'Insufficient';
  growth: number;                                    // -1..1
  months: number;                                    // số tháng có data
};

export type NormalizedSources = {
  direct: number | null;
  searchOrganic: number | null;
  searchPaid: number | null;
  social: number | null;
  referrals: number | null;
  mail: number | null;
  displayAds: number | null;
  genAI: number | null;
  affiliate: number | null;
};

export type ProviderErrorCode =
  | 'invalid_params'
  | 'invalid_api_key'
  | 'missing_api_key'
  | 'invalid_api_key_owner'
  | 'insufficient_credits'
  | 'rate_limit_exceeded'
  | 'internal_error'
  | 'validation_failure'
  | 'network_error'
  | 'timeout'
  | 'abort';

export class ProviderError extends Error {
  constructor(
    public readonly code: ProviderErrorCode,
    message: string,
    public readonly retryAfter?: number,               // seconds
    public readonly httpStatus?: number,
    public readonly providerId?: string,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}
