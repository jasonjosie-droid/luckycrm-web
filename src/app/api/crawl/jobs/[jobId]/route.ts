// GET /api/crawl/jobs/[jobId] — job detail + events timeline.

import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await ctx.params;
  const session = await getSession();
  const authResult = await checkCrawlApiRole('view', session);
  if (authResult instanceof Response) return authResult;

  const job = await prisma.crawlJob.findUnique({ where: { id: jobId } });
  if (!job) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  return NextResponse.json({ ok: true, job });
}
