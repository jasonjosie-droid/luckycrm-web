// K-TRAFFIC-V2-α · D385/D389 (2026-09-11) — route consume registry, apiKey via env bootstrap.
// K-TRAFFIC-V2-α bootstrap env — γ will swap to resolveEnrichmentKey (β D386) post-land.
// Auth: crawl.view (bất kỳ session).

import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { enrichDomain } from '@/lib/enrich/pipeline';
import { ProviderError, type TrafficScope } from '@/lib/enrich/provider';
import type { EnrichmentProviderId } from '@/lib/enrich/providers.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: Request, ctx: { params: Promise<{ domain: string }> }) {
  const { domain } = await ctx.params;
  const url = new URL(req.url);
  const scope = (url.searchParams.get('scope') === 'full' ? 'full' : 'traffic') as TrafficScope;

  const session = await getSession();
  const auth = await checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;

  const providerId: EnrichmentProviderId = 'sitedata-goany';
  const apiKey = process.env.SITEDATA_GOANY_API_KEY ?? '';
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: 'no-api-key', hint: 'β chưa land · env SITEDATA_GOANY_API_KEY chưa set' },
      { status: 503 },
    );
  }

  try {
    const result = await enrichDomain(decodeURIComponent(domain), { providerId, apiKey, scope });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof ProviderError) {
      const status = err.code === 'insufficient_credits' ? 402
        : err.code === 'invalid_api_key' || err.code === 'missing_api_key' ? 401
        : err.code === 'rate_limit_exceeded' ? 429
        : err.code === 'invalid_params' ? 400
        : 500;
      return NextResponse.json(
        { ok: false, error: err.message, code: err.code },
        { status },
      );
    }
    return NextResponse.json(
      { ok: false, error: (err as Error).message || 'internal', code: 'internal_error' },
      { status: 500 },
    );
  }
}
