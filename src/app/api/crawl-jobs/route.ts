// Crawl jobs history — list CrawlJob per platform.

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await getSession();
  const auth = await checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const platform = req.nextUrl.searchParams.get('platform');
  const limit = Math.min(Number(req.nextUrl.searchParams.get('limit')) || 50, 200);
  const items = await prisma.crawlJob.findMany({
    where: platform ? { platform } : undefined,
    orderBy: { startedAt: 'desc' },
    take: limit,
    select: {
      id: true, platform: true, triggerType: true, status: true,
      startedAt: true, completedAt: true,
      totalFound: true, totalNew: true, totalUpdated: true, totalDead: true,
      error: true,
    },
  });
  return NextResponse.json({ ok: true, items });
}
