// Affiliate Programs — list by platform, filter status/search, paginated + bulk delete.

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(req: NextRequest) {
  const _gate = await checkFeatureApi('metaspy.affiliate-programs');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const p = req.nextUrl.searchParams;
  if (p.get('all') === '1') {
    const r = await prisma.affiliateProgram.deleteMany({});
    return NextResponse.json({ ok: true, deleted: r.count });
  }
  const platform = p.get('platform');
  if (!platform) return NextResponse.json({ ok: false, error: 'missing platform' }, { status: 400 });
  const r = await prisma.affiliateProgram.deleteMany({ where: { platform } });
  return NextResponse.json({ ok: true, deleted: r.count });
}

export async function GET(req: NextRequest) {
  const _gate = await checkFeatureApi('metaspy.affiliate-programs');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const p = req.nextUrl.searchParams;
  const platform = p.get('platform') || 'rewardful';
  const status = p.get('status') || 'all';
  const q = p.get('q')?.trim().toLowerCase();
  const limit = Math.min(Number(p.get('limit')) || 100, 500);

  const where: Record<string, unknown> = { platform };
  if (status !== 'all') where.status = status;
  if (q) {
    where.OR = [
      { name: { contains: q, mode: 'insensitive' } },
      { domain: { contains: q, mode: 'insensitive' } },
      { network: { contains: q, mode: 'insensitive' } },
    ];
  }

  const [items, total, counts] = await Promise.all([
    prisma.affiliateProgram.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: limit,
    }),
    prisma.affiliateProgram.count({ where }),
    prisma.affiliateProgram.groupBy({
      by: ['platform'],
      _count: { id: true },
    }),
  ]);

  const platformCounts = Object.fromEntries(counts.map((c) => [c.platform, c._count.id]));
  return NextResponse.json({ ok: true, items, total, platformCounts });
}
