// GET /api/spy/scan?value=example.com&type=domain&limit=100
// SSE stream Ads Transparency crawl + persist AdCreative + owner detect.
// Auth: crawl.trigger.

import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { sseResponse } from '@/lib/sse';
import { runGoogleAdsTcCrawler, persistAdCreatives } from '@/lib/crawlers/google-ads-transparency';
import { getActiveProxyUrls } from '@/lib/crawlers/proxy-pool-store';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 600;

export async function GET(req: Request) {
  const _gate = await checkFeatureApi('metaspy.spy-hub');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;

  const url = new URL(req.url);
  const value = url.searchParams.get('value') || '';
  const type = (url.searchParams.get('type') || 'domain') as 'domain' | 'advertiser_id';
  const limit = Number(url.searchParams.get('limit')) || 500;

  if (!value) {
    return new Response(JSON.stringify({ ok: false, error: 'missing value' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const job = await prisma.crawlJob.create({
    data: {
      platform: 'google-ads-transparency',
      triggeredBy: auth.sub,
      triggerType: 'manual',
      status: 'running',
      options: { value, type, limit } as object,
      events: [] as unknown as object,
    },
  });

  return sseResponse(async (send, abortSignal) => {
    send('status', { message: `Spy scan started (job ${job.id}).` });
    try {
      const proxies = await getActiveProxyUrls();
      const creatives = await runGoogleAdsTcCrawler(
        (event) => send(event.type, event as unknown as Record<string, unknown>),
        { limit, query: { value, type }, proxies, abortSignal },
      );
      if (abortSignal.aborted) {
        await prisma.crawlJob.update({
          where: { id: job.id },
          data: { status: 'cancelled', completedAt: new Date() },
        });
        return;
      }
      send('status', { message: `Persisting ${creatives.length} creatives…` });
      const persist = await persistAdCreatives(creatives, type === 'domain' ? value : undefined);
      await prisma.crawlJob.update({
        where: { id: job.id },
        data: {
          status: 'completed',
          completedAt: new Date(),
          totalFound: persist.total,
          totalNew: persist.total,
          totalUpdated: 0,
          totalDead: 0,
        },
      });
      send('done', { total: persist.total, owners: persist.owners });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.crawlJob.update({
        where: { id: job.id },
        data: { status: 'failed', completedAt: new Date(), error: message },
      });
      send('error', { message });
    }
  }, req);
}
