// K-TRAFFIC-V2-α · D385/D389 (2026-09-11) — SSE consume registry, event payload đổi shape.
// Field rename: `monthlyVisits` → `visits` (D389 · consumer γ TrafficAnalysisClient re-map).

import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { sseResponse } from '@/lib/sse';
import { prisma } from '@/lib/db';
import { enrichDomain } from '@/lib/enrich/pipeline';
import { ProviderError } from '@/lib/enrich/provider';
import type { EnrichmentProviderId } from '@/lib/enrich/providers.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 600;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const _gate = await checkFeatureApi('metaspy.traffic-analysis');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  const batch = await prisma.trafficBatch.findUnique({ where: { id } });
  if (!batch) return new Response(JSON.stringify({ ok: false, error: 'not found' }), { status: 404 });
  const body = await req.json().catch(() => null) as { onlyDomains?: string[] } | null;
  const allDomains = (batch.domains as unknown as string[]) || [];
  const domains = body?.onlyDomains?.length ? allDomains.filter((d) => body.onlyDomains!.includes(d)) : allDomains;
  if (!domains.length) return new Response(JSON.stringify({ ok: false, error: 'empty batch' }), { status: 400 });

  const providerId: EnrichmentProviderId = 'sitedata-goany';
  const apiKey = process.env.SITEDATA_GOANY_API_KEY ?? '';

  return sseResponse(async (send, abortSignal) => {
    if (!apiKey) {
      send('failed', { error: 'no-api-key', hint: 'β chưa land · env SITEDATA_GOANY_API_KEY chưa set' });
      send('done', { done: 0 });
      return;
    }
    send('status', { message: `Enrich ${domains.length} domain trong batch "${batch.name}" (provider: ${providerId})...` });
    let done = 0;
    for (const domain of domains) {
      if (abortSignal.aborted) { send('status', { message: 'Cancelled.' }); break; }
      try {
        const result = await enrichDomain(domain, { providerId, apiKey, scope: 'traffic', signal: abortSignal });
        send('enriched', {
          domain,
          provider: result.provider,
          visits: result.traffic?.visits ?? null,
          trend: result.traffic?.trend ?? null,
          growth: result.traffic?.growth ?? null,
          network: result.network?.name ?? null,
          cached: result.cached,
        });
      } catch (err) {
        const code = err instanceof ProviderError ? err.code : undefined;
        send('failed', { domain, error: (err as Error).message ?? 'unknown', code });
      }
      done++;
      send('progress', { done, total: domains.length });
    }
    send('done', { done });
  }, req);
}
