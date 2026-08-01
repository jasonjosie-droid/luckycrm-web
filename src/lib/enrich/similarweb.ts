// SimilarWeb Free client — port từ LuckyAds lib/traffic.js similarwebFree.
// Endpoint public không cần API key: `https://data.similarweb.com/api/v1/data?domain=X`.

export type SwMetrics = {
  monthlyVisits: number | null;
  bounceRate: number | null;
  pagesPerVisit: number | null;
  visitDuration: number | null;
  globalRank: number | null;
  countryRank: number | null;
  categoryRank: number | null;
  category: string | null;
  topCountry: string | null;
  topCountryShare: number | null;
  topKeyword: string | null;
  trafficSources: unknown;
};

export type SwExtended = {
  topCountries: unknown[];
  topKeywords: unknown[];
  monthlyTrend: Record<string, number>;
  globalRank: number | null;
  countryRank: number | null;
  countryCode: string | null;
  categoryRank: number | null;
  category: string | null;
};

function normalize(data: Record<string, unknown>): SwMetrics {
  const engagement = (data.Engagments || data.engagement || (data.data as unknown[])?.[0] || {}) as Record<string, unknown>;
  const countries = ((data.TopCountryShares || data.top_countries || []) as Array<Record<string, unknown>>);
  const estimated = data.EstimatedMonthlyVisits;
  let latestEstimated: unknown = null;
  if (estimated && typeof estimated === 'object') {
    const entries = Object.entries(estimated as Record<string, unknown>).sort(([a], [b]) => String(b).localeCompare(String(a)));
    latestEstimated = entries[0]?.[1];
  } else {
    latestEstimated = estimated;
  }
  const num = (v: unknown) => Number(v) || null;
  return {
    monthlyVisits: num(engagement.Visits ?? latestEstimated ?? data.visits),
    bounceRate: num(engagement.BounceRate ?? data.BounceRate ?? data.bounce_rate),
    pagesPerVisit: num(engagement.PagePerVisit ?? data.PagesPerVisit ?? data.pages_per_visit),
    visitDuration: num(engagement.TimeOnSite ?? data.TimeOnSite ?? data.average_visit_duration),
    globalRank: num((data.GlobalRank as { Rank?: unknown })?.Rank ?? data.global_rank ?? data.rank),
    countryRank: num((data.CountryRank as { Rank?: unknown })?.Rank ?? data.country_rank),
    categoryRank: num((data.CategoryRank as { Rank?: unknown })?.Rank ?? data.category_rank),
    category: (data.Category ?? (data.CategoryRank as { Category?: unknown })?.Category ?? data.SiteCategory ?? data.category ?? null) as string | null,
    topCountry: (countries[0]?.CountryCode ?? countries[0]?.country ?? null) as string | null,
    topCountryShare: num(countries[0]?.Value ?? countries[0]?.share),
    topKeyword: ((data.TopKeywords as Array<{ Name?: string }>)?.[0]?.Name ?? (data.top_keywords as Array<{ keyword?: string }>)?.[0]?.keyword ?? null),
    trafficSources: data.TrafficSources ?? data.traffic_sources ?? null,
  };
}

function extended(data: Record<string, unknown>): SwExtended {
  return {
    topCountries: ((data.TopCountryShares as unknown[]) || []).slice(0, 6),
    topKeywords: ((data.TopKeywords as unknown[]) || []).slice(0, 5),
    monthlyTrend: (data.EstimatedMonthlyVisits as Record<string, number>) || {},
    globalRank: ((data.GlobalRank as { Rank?: number })?.Rank || null),
    countryRank: ((data.CountryRank as { Rank?: number })?.Rank || null),
    countryCode: ((data.CountryRank as { CountryCode?: string })?.CountryCode || null),
    categoryRank: ((data.CategoryRank as { Rank?: number })?.Rank || null),
    category: (data.Category as string) || null,
  };
}

export async function fetchSimilarwebFree(domain: string): Promise<{ metrics: SwMetrics; extended: SwExtended } | { error: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const url = `https://data.similarweb.com/api/v1/data?domain=${encodeURIComponent(domain)}`;
    const res = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'Mozilla/5.0 LKCRM' } });
    if (res.status === 403) return { error: 'endpoint-403' };
    if (res.status === 429) return { error: 'rate-limit' };
    if (!res.ok) return { error: `http-${res.status}` };
    const data = await res.json();
    return { metrics: normalize(data), extended: extended(data) };
  } catch (err) {
    return { error: (err as Error).message };
  } finally {
    clearTimeout(timer);
  }
}
