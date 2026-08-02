// GET  /api/schedule                   — list tất cả CrawlSchedule (view)
// POST /api/schedule                   — upsert per platform (MASTERMIND+OWNER only)
//        body: { platform, cadence, hourUtc, dayOfWeek, enabled }

import { NextResponse } from 'next/server';
import { getSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { CRAWLER_PLATFORMS } from '@/lib/crawlers/registry';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  const auth = checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const schedules = await prisma.crawlSchedule.findMany({ orderBy: { platform: 'asc' } });
  return NextResponse.json({ ok: true, schedules });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const isMastermind = session.isMastermind;
  if (!isMastermind && !await hasWsRole(session, 'OWNER')) {
    return NextResponse.json({ ok: false, error: 'forbidden', need: 'MASTERMIND|OWNER' }, { status: 403 });
  }

  const body = await req.json();
  const platform = String(body?.platform || '').trim();
  const cadence = String(body?.cadence || 'manual');
  if (!platform || !['manual', 'daily', 'weekly'].includes(cadence)) {
    return NextResponse.json({ ok: false, error: 'invalid cadence' }, { status: 400 });
  }
  // Chống zombie schedule cho platform không tồn tại — cron sẽ tick nhưng không có crawler.
  if (!(CRAWLER_PLATFORMS as readonly string[]).includes(platform)) {
    return NextResponse.json({
      ok: false, error: 'unknown platform',
      allowed: CRAWLER_PLATFORMS,
    }, { status: 400 });
  }
  const hourUtc = body.hourUtc == null ? null : Math.max(0, Math.min(23, Number(body.hourUtc)));
  const dayOfWeek = body.dayOfWeek == null ? null : Math.max(0, Math.min(6, Number(body.dayOfWeek)));

  const existing = await prisma.crawlSchedule.findUnique({ where: { platform } });
  const data = {
    platform,
    cadence,
    hourUtc: cadence === 'manual' ? null : hourUtc ?? 0,
    dayOfWeek: cadence === 'weekly' ? dayOfWeek ?? 1 : null,
    enabled: body.enabled !== false,
    updatedBy: session.sub,
  };
  const row = existing
    ? await prisma.crawlSchedule.update({ where: { platform }, data })
    : await prisma.crawlSchedule.create({ data });
  return NextResponse.json({ ok: true, schedule: row });
}
