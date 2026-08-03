// GET /api/crawl/jobs?platform=xxx&limit=20 — list crawl jobs (all platforms nếu không truyền).

import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await getSession();
  const authResult = await checkCrawlApiRole('view', session);
  if (authResult instanceof Response) return authResult;

  const url = new URL(req.url);
  const platform = url.searchParams.get('platform') || undefined;
  const limit = Math.min(Number(url.searchParams.get('limit')) || 20, 100);
  const jobs = await prisma.crawlJob.findMany({
    where: platform ? { platform } : {},
    orderBy: { startedAt: 'desc' },
    take: limit,
    select: {
      id: true, platform: true, triggeredBy: true, triggerType: true, status: true,
      startedAt: true, completedAt: true,
      totalFound: true, totalNew: true, totalUpdated: true, totalDead: true,
      error: true,
    },
  });
  return NextResponse.json({ ok: true, jobs });
}
