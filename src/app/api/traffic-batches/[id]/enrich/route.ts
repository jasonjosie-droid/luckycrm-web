// SSE enrich all domains in batch — reuses lib/enrich/pipeline.

import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { sseResponse } from '@/lib/sse';
import { prisma } from '@/lib/db';
import { enrichDomain } from '@/lib/enrich/pipeline';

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

  return sseResponse(async (send, abortSignal) => {
    send('status', { message: `Enrich ${domains.length} domain trong batch "${batch.name}"...` });
    let done = 0;
    for (const domain of domains) {
      if (abortSignal.aborted) { send('status', { message: 'Cancelled.' }); break; }
      try {
        const result = await enrichDomain(domain);
        send('enriched', {
          domain,
          monthlyVisits: result.similarweb?.visits ?? null,
          trend: result.similarweb?.trend ?? null,
          growth: result.similarweb?.growth ?? null,
          network: result.network?.name ?? null,
          cached: result.cached,
        });
      } catch (err) {
        send('failed', { domain, error: (err as Error).message });
      }
      done++;
      send('progress', { done, total: domains.length });
    }
    send('done', { done });
  }, req);
}
