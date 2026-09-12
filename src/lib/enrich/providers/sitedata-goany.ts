// K-TRAFFIC-V2-α · D389 (2026-09-11) — sitedata-goany adapter.
// Maps GoAnyAPI 3 endpoint (traffic · dr · backlink) → NormalizedResult.
// Reference: plans/_standing/references/GOANYAPI.md §3.2 (traffic), §3.3 (dr), §3.5 (backlink).
// Bearer auth · 5 RPS via ../throttle · Retry-After honor · exp-backoff.
// GOTCHA: 'Engagments' literal typo (per GoAnyAPI §3.2) — parser MUST match.

import { throttled5Rps, callWithRetry } from '../throttle';
import {
  ProviderError,
  type ProviderErrorCode,
  type TrafficProvider,
  type TrafficFetchInput,
  type NormalizedResult,
} from '../provider';
import { computeTrend } from '../trend';
import { recordCreditBalance } from '../credit-balance';

const BASE = 'https://api.goanyapi.com/api/v1';
const CALL_TIMEOUT_MS = 15_000;

type GoAnyEnvelope<D> = {
  code: string;
  message: string;
  data?: D;
};

type GoAnyTrafficData = {
  Title?: string;
  Description?: string;
  Category?: string;
  SiteName?: string;
  GlobalRank?: { Rank?: number };
  CountryRank?: { Rank?: number; Country?: number; CountryCode?: string };
  CategoryRank?: { Category?: string; Rank?: number };
  Engagments?: {  // 'Engagments' — API typo, DO NOT correct
    BounceRate?: string;
    Visits?: string;
    TimeOnSite?: string;
    PagePerVisit?: string;
    Month?: string;
    Year?: string;
  };
  Engagements?: GoAnyTrafficData['Engagments'];  // fallback for future spelling fix
  EstimatedMonthlyVisits?: Record<string, number>;
  TopCountryShares?: Array<{ Country?: number; CountryCode?: string; Value?: number }>;
  TopKeywords?: Array<{ Name?: string; Volume?: number; Cpc?: number; EstimatedValue?: number }>;
  TrafficSources?: {
    Direct?: number; Search?: number; Social?: number; Mail?: number;
    Referrals?: number; SocialPaid?: number; SearchPaid?: number; GenAI?: number;
    Affiliate?: number; DisplayAds?: number;
  };
};

type GoAnyTrafficResponse = GoAnyEnvelope<GoAnyTrafficData & { remainingCredits?: number }>;
type GoAnyDrResponse = GoAnyEnvelope<{
  domain?: string; domain_rating?: number; ahrefs_rank?: number; remainingCredits?: number;
}>;
type GoAnyBacklinkResponse = GoAnyEnvelope<{
  backlinks?: number; refdomains?: number; dofollowBacklinks?: number;
  dofollowRefdomains?: number; domainRating?: number; topBacklinks?: unknown[];
  remainingCredits?: number;
}>;

async function sitedataGoanyFetch(input: TrafficFetchInput): Promise<NormalizedResult> {
  const traffic = await callGoAnyApi<GoAnyTrafficResponse>({
    path: '/traffic',
    query: { domain: input.domain, month: '3' },
    apiKey: input.apiKey,
    signal: input.signal,
  });

  let dr: GoAnyDrResponse | null = null;
  let backlink: GoAnyBacklinkResponse | null = null;
  if (input.scope === 'full') {
    [dr, backlink] = await Promise.all([
      callGoAnyApi<GoAnyDrResponse>({
        path: '/dr', query: { domain: input.domain }, apiKey: input.apiKey, signal: input.signal,
      }),
      callGoAnyApi<GoAnyBacklinkResponse>({
        path: '/backlink', query: { domain: input.domain }, apiKey: input.apiKey, signal: input.signal,
      }),
    ]);
  }

  if (traffic.data?.remainingCredits != null) recordCreditBalance(traffic.data.remainingCredits);
  if (dr?.data?.remainingCredits != null) recordCreditBalance(dr.data.remainingCredits);
  if (backlink?.data?.remainingCredits != null) recordCreditBalance(backlink.data.remainingCredits);

  return mapToNormalized({ domain: input.domain, traffic, dr, backlink });
}

async function callGoAnyApi<T>(opts: {
  path: string;
  query: Record<string, string>;
  apiKey: string;
  signal?: AbortSignal;
}): Promise<T> {
  const qs = new URLSearchParams(opts.query).toString();
  const url = `${BASE}${opts.path}?${qs}`;
  const doFetch = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('timeout')), CALL_TIMEOUT_MS);
    const combined = opts.signal ? anySignal([opts.signal, controller.signal]) : controller.signal;
    let res: Response;
    try {
      res = await fetch(url, {
        headers: { Authorization: `Bearer ${opts.apiKey}` },
        signal: combined,
      });
    } catch (err) {
      clearTimeout(timer);
      const e = err as { name?: string; message?: string };
      if (opts.signal?.aborted) {
        throw new ProviderError('abort', 'aborted by caller', undefined, undefined, 'sitedata-goany');
      }
      if (e?.name === 'AbortError' || /aborted|timeout/i.test(e?.message || '')) {
        throw new ProviderError('timeout', `timeout after ${CALL_TIMEOUT_MS}ms`, undefined, undefined, 'sitedata-goany');
      }
      throw new ProviderError('network_error', e?.message || 'network error', undefined, undefined, 'sitedata-goany');
    }
    clearTimeout(timer);
    if (!res.ok) throw await mapErrorResponse(res);
    const body = await res.json();
    return body as T;
  };
  return callWithRetry(() => throttled5Rps(opts.apiKey, doFetch), { maxAttempts: 3 });
}

async function mapErrorResponse(res: Response): Promise<ProviderError> {
  let code: ProviderErrorCode = 'internal_error';
  let msg = `HTTP ${res.status}`;
  let retryAfter: number | undefined;
  const retryHeader = res.headers.get('Retry-After');
  if (retryHeader) {
    const asNum = Number(retryHeader);
    retryAfter = Number.isFinite(asNum) ? asNum : parseHttpDateSeconds(retryHeader);
  }
  try {
    const body = await res.json();
    const c = body?.code;
    if (typeof c === 'string' && /^(invalid_params|invalid_api_key|missing_api_key|invalid_api_key_owner|insufficient_credits|rate_limit_exceeded|internal_error|validation_failure)$/.test(c)) {
      code = c as ProviderErrorCode;
    } else {
      code = mapStatusToCode(res.status);
    }
    if (typeof body?.message === 'string') msg = body.message;
  } catch {
    code = mapStatusToCode(res.status);
  }
  return new ProviderError(code, msg, retryAfter, res.status, 'sitedata-goany');
}

function mapStatusToCode(status: number): ProviderErrorCode {
  if (status === 400) return 'invalid_params';
  if (status === 401) return 'invalid_api_key';
  if (status === 402) return 'insufficient_credits';
  if (status === 403) return 'invalid_api_key_owner';
  if (status === 422) return 'validation_failure';
  if (status === 429) return 'rate_limit_exceeded';
  return 'internal_error';
}

function parseHttpDateSeconds(header: string): number | undefined {
  const t = Date.parse(header);
  if (!Number.isFinite(t)) return undefined;
  return Math.max(0, Math.ceil((t - Date.now()) / 1000));
}

function anySignal(signals: AbortSignal[]): AbortSignal {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  for (const s of signals) {
    if (s.aborted) { controller.abort(); break; }
    s.addEventListener('abort', onAbort, { once: true });
  }
  return controller.signal;
}

function parseNum(v: unknown): number | null {
  if (v == null) return null;
  const n = typeof v === 'string' ? parseFloat(v) : Number(v);
  return Number.isFinite(n) ? n : null;
}

function parseInt10(v: unknown): number | null {
  if (v == null) return null;
  const n = typeof v === 'string' ? parseInt(v, 10) : Number(v);
  return Number.isFinite(n) ? n : null;
}

function nextLatestEmv(emv: Record<string, number>): number | null {
  const entries = Object.entries(emv).sort(([a], [b]) => b.localeCompare(a));
  const v = entries[0]?.[1];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function mapToNormalized(input: {
  domain: string;
  traffic: GoAnyTrafficResponse;
  dr: GoAnyDrResponse | null;
  backlink: GoAnyBacklinkResponse | null;
}): NormalizedResult {
  const t = (input.traffic.data ?? {}) as GoAnyTrafficData & { remainingCredits?: number };
  // GOTCHA: 'Engagments' is misspelled in the API — do NOT correct.
  const engagement = (t.Engagments ?? t.Engagements ?? {}) as NonNullable<GoAnyTrafficData['Engagments']>;
  const emv = (t.EstimatedMonthlyVisits ?? {}) as Record<string, number>;
  const topCountries = (t.TopCountryShares ?? []).slice(0, 6).map((row) => ({
    code: String(row.CountryCode ?? ''),
    share: parseNum(row.Value) ?? 0,
  }));
  const topKeywords = (t.TopKeywords ?? []).slice(0, 5).map((row) => ({
    keyword: String(row.Name ?? ''),
    volume: parseNum(row.Volume),
  }));
  const src = t.TrafficSources ?? {};
  const trendR = computeTrend(emv);
  // Credit sum: /traffic month=3 = 2; /dr = 2; /backlink = 4
  const creditSpent = 2 + (input.dr ? 2 : 0) + (input.backlink ? 4 : 0);

  return {
    domain: input.domain,
    provider: 'sitedata-goany',
    metrics: {
      monthlyVisits: parseInt10(engagement.Visits) ?? nextLatestEmv(emv),
      bounceRate: parseNum(engagement.BounceRate),
      pagesPerVisit: parseNum(engagement.PagePerVisit),
      visitDuration: parseNum(engagement.TimeOnSite),
      globalRank: parseInt10(t.GlobalRank?.Rank),
      countryRank: parseInt10(t.CountryRank?.Rank),
      category: (t.Category ?? null) as string | null,
    },
    extended: {
      topCountries,
      topKeywords,
      monthlyTrend: emv,
      domainRating: parseInt10(input.dr?.data?.domain_rating) ?? null,
      backlinkCount: parseInt10(input.backlink?.data?.backlinks) ?? null,
      referringDomains: parseInt10(input.backlink?.data?.refdomains) ?? null,
    },
    trend: { trend: trendR.trend, growth: trendR.growth, months: trendR.months },
    sources: {
      direct: parseNum(src.Direct),
      searchOrganic: parseNum(src.Search),
      searchPaid: parseNum(src.SearchPaid),
      social: parseNum(src.Social),
      referrals: parseNum(src.Referrals),
      mail: parseNum(src.Mail),
      displayAds: parseNum(src.DisplayAds),
      genAI: parseNum(src.GenAI),
      affiliate: parseNum(src.Affiliate),
    },
    fetchedAt: new Date().toISOString(),
    creditSpent,
  };
}

export const sitedataGoany: TrafficProvider = {
  id: 'sitedata-goany',
  displayName: 'SiteData (GoAnyAPI)',
  fetch: sitedataGoanyFetch,
};
