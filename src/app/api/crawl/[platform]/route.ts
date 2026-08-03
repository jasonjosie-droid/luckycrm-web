// GET /api/crawl/[platform] — SSE stream 1 crawl run.
// Auth: session + `crawl.trigger` permission (SYSTEM + OWNER + ADMIN + MANAGER).
// Query params:
//   ?limit=100                 — max results (0 = tất cả)
//   ?token=xxx                 — UpPromote Bearer (chỉ platform uppromote)
//   ?mode=all-offers|new-offers— UpPromote mode
// Lifecycle: tạo CrawlJob (status=running) → stream progress → completed/failed/cancelled.

import { getSession } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { sseResponse } from '@/lib/sse';
import { bootstrapCrawlers } from '@/lib/crawlers/register-all';
import { getCrawler } from '@/lib/crawlers/registry';
import { persistCrawlResult } from '@/lib/crawlers/persist';
import type { PartialProgram, CrawlerProgress } from '@/lib/crawlers/types';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 600;      // Vercel cap; DO droplet không giới hạn

bootstrapCrawlers();

export async function GET(req: Request, ctx: { params: Promise<{ platform: string }> }) {
  const { platform } = await ctx.params;
  const session = await getSession();
  const authResult = await checkCrawlApiRole('trigger', session);
  if (authResult instanceof Response) return authResult;

  const crawler = getCrawler(platform);
  if (!crawler) {
    return new Response(JSON.stringify({ ok: false, error: `unknown platform: ${platform}` }), {
      status: 404, headers: { 'Content-Type': 'application/json' },
    });
  }

  const url = new URL(req.url);
  const limit = Number(url.searchParams.get('limit')) || 0;
  const token = url.searchParams.get('token') || '';
  const mode = url.searchParams.get('mode') || '';
  const sources = url.searchParams.get('sources')?.split(',').filter(Boolean) || undefined;
  const candidatesRaw = url.searchParams.get('candidates') || '';
  const candidates = candidatesRaw ? candidatesRaw.split(/[,\n;]+/).map((s) => s.trim()).filter(Boolean) : undefined;
  const fullRefresh = url.searchParams.get('fullRefresh') === '1';

  // H11 fix: check-and-create must be atomic. Under Serializable isolation,
  // two concurrent triggers will conflict and one will be aborted — the caller
  // sees the same 409 as if the check happened after the other insert. Previous
  // separate findFirst + create left a window where both callers saw "no running
  // job" and created two rows (doubled snapshots, doubled provider rate-limit).
  let job;
  try {
    job = await prisma.$transaction(async (tx) => {
      const running = await tx.crawlJob.findFirst({
        where: { platform, status: { in: ['queued', 'running'] } },
        select: { id: true },
      });
      if (running) {
        // Sentinel — caught below and translated to a 409 response.
        throw new Error(`CRAWL_ALREADY_RUNNING:${running.id}`);
      }
      return await tx.crawlJob.create({
        data: {
          platform,
          triggeredBy: authResult.sub,
          triggerType: 'manual',
          status: 'running',
          options: { limit, mode, sources, candidates: candidates?.length, fullRefresh, ...(token ? { hasToken: true } : {}) } as object,
          events: [] as unknown as object,
        },
      });
    }, { isolationLevel: 'Serializable' });
  } catch (err) {
    const msg = (err as Error).message || '';
    if (msg.startsWith('CRAWL_ALREADY_RUNNING:')) {
      const jobId = msg.split(':')[1];
      return new Response(JSON.stringify({ ok: false, error: 'already-running', jobId }), {
        status: 409, headers: { 'Content-Type': 'application/json' },
      });
    }
    // Serializable conflict (another tx won the race and created its job)
    // → treat as "already-running" without the exact winning id.
    return new Response(JSON.stringify({ ok: false, error: 'already-running' }), {
      status: 409, headers: { 'Content-Type': 'application/json' },
    });
  }

  return sseResponse(async (send, abortSignal) => {
    const events: Array<{ at: string; type: string; message?: string }> = [];
    const pushEvent = (event: CrawlerProgress) => {
      if (event.type === 'status' || event.type === 'error') {
        events.push({ at: new Date().toISOString(), type: event.type, message: event.message });
        if (events.length > 120) events.shift();
      }
      send(event.type, event as unknown as Record<string, unknown>);
    };

    send('status', { message: `Job ${job.id} started (${crawler.displayName}).` });

    let programs: PartialProgram[] = [];
    try {
      const result = await crawler.run(pushEvent, {
        limit,
        query: (token || mode || sources || candidates || fullRefresh) ? { token, mode, sources, candidates, fullRefresh } : undefined,
        abortSignal,
      });
      programs = result as PartialProgram[];

      if (abortSignal.aborted) {
        await prisma.crawlJob.update({
          where: { id: job.id },
          data: { status: 'cancelled', completedAt: new Date(), events: events as unknown as object },
        });
        send('status', { message: 'Cancelled by client.' });
        return;
      }

      // Persist + diff
      send('status', { message: `Persisting ${programs.length} programs…` });
      const persistResult = await persistCrawlResult(job.id, platform, programs);
      await prisma.crawlJob.update({
        where: { id: job.id },
        data: {
          status: 'completed',
          completedAt: new Date(),
          totalFound: persistResult.total,
          totalNew: persistResult.created,
          totalUpdated: persistResult.updated,
          totalDead: persistResult.dead,
          events: events as unknown as object,
        },
      });
      send('done', {
        total: persistResult.total,
        created: persistResult.created,
        updated: persistResult.updated,
        dead: persistResult.dead,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.crawlJob.update({
        where: { id: job.id },
        data: {
          status: 'failed',
          completedAt: new Date(),
          error: message,
          totalFound: programs.length,
          events: events as unknown as object,
        },
      });
      send('error', { message });
    }
  }, req);
}
