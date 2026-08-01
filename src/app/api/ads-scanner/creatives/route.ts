// Ads Scanner — list AdCreative filtered by domain/advertiserId/format/days.
// View mode: 'ads' | 'domains' | 'advertisers' (aggregated).

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await getSession();
  const auth = checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const p = req.nextUrl.searchParams;
  const view = p.get('view') || 'ads';
  const format = p.get('format');
  const activeDays = Number(p.get('activeDays')) || 0;
  const newDays = Number(p.get('newDays')) || 0;
  const onlyNew = p.get('onlyNew') === '1';
  const search = p.get('q')?.trim().toLowerCase();
  const limit = Math.min(Number(p.get('limit')) || 200, 1000);

  const where: Record<string, unknown> = {};
  if (format && format !== 'all') where.format = format.toLowerCase();
  if (activeDays > 0) {
    const cutoff = new Date(Date.now() - activeDays * 24 * 60 * 60 * 1000);
    where.lastShown = { gte: cutoff };
  }
  if (onlyNew && newDays > 0) {
    const cutoff = new Date(Date.now() - newDays * 24 * 60 * 60 * 1000);
    where.firstShown = { gte: cutoff };
  }
  if (search) {
    where.OR = [
      { domain: { contains: search, mode: 'insensitive' } },
      { advertiserName: { contains: search, mode: 'insensitive' } },
    ];
  }

  if (view === 'ads') {
    const items = await prisma.adCreative.findMany({
      where,
      orderBy: { lastShown: 'desc' },
      take: limit,
    });
    return NextResponse.json({ ok: true, items });
  }

  if (view === 'domains') {
    const rows = await prisma.adCreative.groupBy({
      by: ['domain'],
      where: { ...where, domain: { not: null } },
      _count: { creativeId: true },
      _max: { lastShown: true },
      _min: { firstShown: true },
      orderBy: { _count: { creativeId: 'desc' } },
      take: limit,
    });
    const items = rows.map((r) => ({
      domain: r.domain,
      creatives: r._count.creativeId,
      firstShown: r._min.firstShown,
      lastShown: r._max.lastShown,
    }));
    return NextResponse.json({ ok: true, items });
  }

  if (view === 'advertisers') {
    const rows = await prisma.adCreative.groupBy({
      by: ['advertiserId', 'advertiserName'],
      where,
      _count: { creativeId: true },
      _max: { lastShown: true },
      _min: { firstShown: true },
      orderBy: { _count: { creativeId: 'desc' } },
      take: limit,
    });
    const items = rows.map((r) => ({
      advertiserId: r.advertiserId,
      advertiserName: r.advertiserName,
      creatives: r._count.creativeId,
      firstShown: r._min.firstShown,
      lastShown: r._max.lastShown,
    }));
    return NextResponse.json({ ok: true, items });
  }

  return NextResponse.json({ ok: false, error: 'invalid view' }, { status: 400 });
}
