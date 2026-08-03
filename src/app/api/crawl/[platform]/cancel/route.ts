// POST /api/crawl/[platform]/cancel — set job đang running → cancelled.
// Worker check flag qua CrawlJob.status mỗi vòng (poll cheap trong crawler loop).
// Nếu SSE stream còn active client-side có thể chỉ cần abort fetch — endpoint này backup cho case network drop.

import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(_req: Request, ctx: { params: Promise<{ platform: string }> }) {
  const { platform } = await ctx.params;
  const session = await getSession();
  const authResult = await checkCrawlApiRole('trigger', session);
  if (authResult instanceof Response) return authResult;

  const active = await prisma.crawlJob.findFirst({
    where: { platform, status: { in: ['queued', 'running'] } },
    select: { id: true },
  });
  if (!active) {
    return NextResponse.json({ ok: false, error: 'no-active-job' }, { status: 404 });
  }
  await prisma.crawlJob.update({
    where: { id: active.id },
    data: { status: 'cancelled', completedAt: new Date() },
  });
  return NextResponse.json({ ok: true, jobId: active.id });
}
