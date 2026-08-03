// Ads Scanner — SSE scan endpoint. Wraps runGoogleAdsTcCrawler + persist + tracks AdsScanSession.
// POST body: { mode: 'domain'|'advertiser', targets: string[], format?, limit?, startDate?, endDate?, country? }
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

export async function POST(req: Request) {
  const _gate = await checkFeatureApi('metaspy.ads-scanner');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;

  const body = await req.json().catch(() => null) as {
    mode?: 'domain' | 'advertiser';
    targets?: string[];
    format?: string;
    limit?: number;
    startDate?: string;
    endDate?: string;
    country?: string;
  } | null;

  const mode = body?.mode === 'advertiser' ? 'advertiser' : 'domain';
  const targets = (body?.targets || []).map((t) => String(t).trim()).filter(Boolean);
  if (!targets.length) return new Response(JSON.stringify({ ok: false, error: 'missing targets' }), { status: 400 });

  const scanSession = await prisma.adsScanSession.create({
    data: {
      mode,
      targets: targets as unknown as object,
      format: body?.format || 'ALL',
      limit: Number(body?.limit) || 0,
      startDate: body?.startDate || null,
      endDate: body?.endDate || null,
      country: body?.country || null,
      status: 'running',
      totalTargets: targets.length,
      triggeredBy: auth.sub,
    },
  });

  return sseResponse(async (send, abortSignal) => {
    send('session', { sessionId: scanSession.id, mode, totalTargets: targets.length });
    const proxies = await getActiveProxyUrls();
    const type = mode === 'domain' ? 'domain' : 'advertiser_id';
    let totalCreatives = 0;
    let doneTargets = 0;

    try {
      for (const target of targets) {
        if (abortSignal.aborted) break;
        send('target-start', { target, index: doneTargets });
        try {
          const creatives = await runGoogleAdsTcCrawler(
            (event) => send(event.type, event as unknown as Record<string, unknown>),
            {
              limit: Number(body?.limit) || 500,
              query: { value: target, type },
              proxies,
              abortSignal,
            },
          );
          if (abortSignal.aborted) break;
          const persist = await persistAdCreatives(creatives, type === 'domain' ? target : undefined);
          totalCreatives += persist.total;
          send('target-done', { target, creatives: persist.total, owners: persist.owners });
        } catch (err) {
          send('target-error', { target, error: (err as Error).message });
        }
        doneTargets++;
        await prisma.adsScanSession.update({
          where: { id: scanSession.id },
          data: { doneTargets, totalCreatives },
        });
        send('progress', { done: doneTargets, total: targets.length });
      }

      const finalStatus = abortSignal.aborted ? 'cancelled' : 'done';
      await prisma.adsScanSession.update({
        where: { id: scanSession.id },
        data: { status: finalStatus, finishedAt: new Date() },
      });
      send('done', { sessionId: scanSession.id, totalCreatives, doneTargets, status: finalStatus });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.adsScanSession.update({
        where: { id: scanSession.id },
        data: { status: 'error', errorMessage: message, finishedAt: new Date() },
      });
      send('error', { message });
    }
  }, req);
}
