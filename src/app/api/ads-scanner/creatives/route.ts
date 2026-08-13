// Ads Scanner — list AdCreative filtered + Winner/VIP filter + pagination + delete.
// View mode: 'ads' | 'domains' | 'advertisers'.

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const _gate = await checkFeatureApi('metaspy.ads-scanner');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const p = req.nextUrl.searchParams;
  const view = p.get('view') || 'ads';
  const format = p.get('format');
  const activeDays = Number(p.get('activeDays')) || 0;
  const newDays = Number(p.get('newDays')) || 0;
  const onlyNew = p.get('onlyNew') === '1';
  const statusMode = p.get('statusMode') || 'all'; // all|active|new|winner|vip
  const winnerDays = Number(p.get('winnerDays')) || 30;
  const vipAds = Number(p.get('vipAds')) || 5;
  const vipDays = Number(p.get('vipDays')) || 60;
  const search = p.get('q')?.trim().toLowerCase();
  const limit = Math.min(Number(p.get('limit')) || 100, 1000);
  const page = Math.max(Number(p.get('page')) || 1, 1);
  const skip = (page - 1) * limit;
  const advertiserFilter = p.get('advertiserId');

  const where: Record<string, unknown> = {};
  if (format && format !== 'all') where.format = format.toLowerCase();
  if (advertiserFilter) where.advertiserId = advertiserFilter;

  // Status mode filters
  if (statusMode === 'active' && activeDays > 0) {
    const cutoff = new Date(Date.now() - activeDays * 24 * 60 * 60 * 1000);
    where.lastShown = { gte: cutoff };
  } else if (statusMode === 'new' || (onlyNew && newDays > 0)) {
    const nDays = statusMode === 'new' ? (newDays || 7) : newDays;
    if (nDays > 0) {
      const cutoff = new Date(Date.now() - nDays * 24 * 60 * 60 * 1000);
      where.firstShown = { gte: cutoff };
    }
  } else if (statusMode === 'winner') {
    where.daysRunning = { gte: winnerDays };
  }

  if (search) {
    where.OR = [
      { domain: { contains: search, mode: 'insensitive' } },
      { advertiserName: { contains: search, mode: 'insensitive' } },
    ];
  }

  if (view === 'ads') {
    const sortParam = p.get('sort') || 'lastShown';
    const sortDir = (p.get('dir') === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc';
    const orderBy = sortParam === 'firstShown' ? { firstShown: sortDir }
      : sortParam === 'daysRunning' ? { daysRunning: sortDir }
      : { lastShown: sortDir };
    const [items, total] = await Promise.all([
      prisma.adCreative.findMany({ where, orderBy, take: limit, skip }),
      prisma.adCreative.count({ where }),
    ]);
    // Nt-3 P2.1 · Join TrafficSnapshot.monthlyVisits per unique domain for Traffic/mo column.
    // Only reads cached snapshots (expiresAt > now); domains without cache get monthlyVisits: null.
    const domains = [...new Set(items.map((i) => i.domain).filter((d): d is string => Boolean(d)))];
    const trafficByDomain = new Map<string, number | null>();
    if (domains.length > 0) {
      const snaps = await prisma.trafficSnapshot.findMany({
        where: { domain: { in: domains }, expiresAt: { gt: new Date() }, status: 'success' },
        select: { domain: true, metrics: true },
      });
      for (const s of snaps) {
        const m = (s.metrics as { monthlyVisits?: number } | null)?.monthlyVisits;
        trafficByDomain.set(s.domain, typeof m === 'number' ? m : null);
      }
    }
    const enriched = items.map((it) => ({
      ...it,
      monthlyVisits: it.domain ? (trafficByDomain.get(it.domain) ?? null) : null,
    }));
    return NextResponse.json({ ok: true, items: enriched, total, page, limit });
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
      skip,
    });
    const items = rows.map((r) => ({
      domain: r.domain,
      creatives: r._count.creativeId,
      firstShown: r._min.firstShown,
      lastShown: r._max.lastShown,
    }));
    return NextResponse.json({ ok: true, items, total: items.length, page, limit });
  }

  if (view === 'advertisers') {
    let rows = await prisma.adCreative.groupBy({
      by: ['advertiserId', 'advertiserName'],
      where,
      _count: { creativeId: true },
      _max: { lastShown: true },
      _min: { firstShown: true },
      orderBy: { _count: { creativeId: 'desc' } },
      take: limit,
      skip,
    });
    // VIP filter: post-group filter (creatives >= vipAds AND lastShown >= vipDays ago)
    if (statusMode === 'vip') {
      const cutoff = new Date(Date.now() - vipDays * 24 * 60 * 60 * 1000);
      rows = rows.filter((r) => r._count.creativeId >= vipAds && r._max.lastShown && r._max.lastShown >= cutoff);
    }
    const items = rows.map((r) => ({
      advertiserId: r.advertiserId,
      advertiserName: r.advertiserName,
      creatives: r._count.creativeId,
      firstShown: r._min.firstShown,
      lastShown: r._max.lastShown,
    }));
    return NextResponse.json({ ok: true, items, total: items.length, page, limit });
  }

  return NextResponse.json({ ok: false, error: 'invalid view' }, { status: 400 });
}

// Bulk delete: ?all=1 (danger) hoặc body {domains: []} / {advertiserIds: []}
export async function DELETE(req: NextRequest) {
  const _gate = await checkFeatureApi('metaspy.ads-scanner');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const p = req.nextUrl.searchParams;
  if (p.get('all') === '1') {
    const r = await prisma.adCreative.deleteMany({});
    return NextResponse.json({ ok: true, deleted: r.count });
  }
  const body = await req.json().catch(() => null) as { domains?: string[]; advertiserIds?: string[] } | null;
  const where: Record<string, unknown> = {};
  if (body?.domains?.length) where.domain = { in: body.domains };
  else if (body?.advertiserIds?.length) where.advertiserId = { in: body.advertiserIds };
  else return NextResponse.json({ ok: false, error: 'missing filter' }, { status: 400 });
  const r = await prisma.adCreative.deleteMany({ where });
  return NextResponse.json({ ok: true, deleted: r.count });
}
