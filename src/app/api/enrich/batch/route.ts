// POST /api/enrich/batch { domains: string[] } — SSE stream enrich concurrent 3.

import { getSession } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { sseResponse } from '@/lib/sse';
import { enrichDomain } from '@/lib/enrich/pipeline';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 600;

const CONCURRENCY = 3;

export async function POST(req: Request) {
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const body = await req.json();
  const domains = Array.isArray(body?.domains) ? (body.domains as string[]) : [];
  if (!domains.length) {
    return new Response(JSON.stringify({ ok: false, error: 'missing domains' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  return sseResponse(async (send, abortSignal) => {
    send('status', { message: `Enriching ${domains.length} domain (concurrency ${CONCURRENCY})…` });
    let done = 0;
    let idx = 0;
    async function worker() {
      while (idx < domains.length && !abortSignal.aborted) {
        const myIdx = idx++;
        const domain = domains[myIdx];
        try {
          const result = await enrichDomain(domain);
          send('enriched', { domain, result });
        } catch (err) {
          send('failed', { domain, error: (err as Error).message });
        }
        done++;
        send('progress', { done, total: domains.length, percent: Math.round((done / domains.length) * 100) });
      }
    }
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    send('done', { total: domains.length });
  }, req);
}
