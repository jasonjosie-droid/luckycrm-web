// K-TRAFFIC-V2-γ · consumes β resolveEnrichmentKey · D386 · post-α SWAP (HANDOFF §H8 [SWAP-α-ENV]).
// D275 hai-cửa · route is server-side · resolveEnrichmentKey is server-only.
// Auth: crawl.view (bất kỳ session).

import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { enrichDomain } from '@/lib/enrich/pipeline';
import { ProviderError, type TrafficScope } from '@/lib/enrich/provider';
import type { EnrichmentProviderId } from '@/lib/enrich/providers.mjs';
import { resolveEnrichmentKey, MissingEnrichmentKeyError } from '@/lib/enrichment/key-resolver';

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

  let apiKey: string;
  try {
    const resolution = await resolveEnrichmentKey(
      { userId: session!.sub, role: session!.role },
      providerId,
    );
    apiKey = resolution.key;
  } catch (err) {
    if (err instanceof MissingEnrichmentKeyError) {
      return NextResponse.json(
        {
          ok: false,
          error: 'no-api-key',
          hint: 'Workspace chưa có enrichment key · yêu cầu qua /settings/enrichment-providers',
          code: 'ENRICHMENT_KEY_UNAVAILABLE',
        },
        { status: 403 },
      );
    }
    throw err;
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
