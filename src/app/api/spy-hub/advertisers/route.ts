// SpyHub advertisers — CRUD API. Auth: view/trigger role.

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const _gate = await checkFeatureApi('metaspy.spy-hub');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const p = req.nextUrl.searchParams;
  const q = p.get('q')?.trim().toLowerCase();
  const source = p.get('source');
  const sortBy = p.get('sortBy') || 'createdAt';
  const sortDir = p.get('sortDir') === 'asc' ? 'asc' : 'desc';
  const limit = Math.min(Number(p.get('limit')) || 500, 2000);
  const page = Math.max(Number(p.get('page')) || 1, 1);
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = {};
  if (q) where.advertiserName = { contains: q, mode: 'insensitive' };
  if (source && source !== 'all') where.source = source;

  const validSort = ['advertiserName', 'source', 'country', 'createdAt'];
  const orderBy = { [validSort.includes(sortBy) ? sortBy : 'createdAt']: sortDir };

  const [items, total] = await Promise.all([
    prisma.spyAdvertiser.findMany({ where, orderBy, take: limit, skip }),
    prisma.spyAdvertiser.count({ where }),
  ]);
  return NextResponse.json({ ok: true, items, total });
}

export async function POST(req: NextRequest) {
  const _gate = await checkFeatureApi('metaspy.spy-hub');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const body = await req.json().catch(() => null) as {
    items?: Array<{ advertiserId: string; advertiserName: string; country?: string }>;
    source?: string;
  } | null;
  if (!body?.items?.length) return NextResponse.json({ ok: false, error: 'missing items' }, { status: 400 });
  const userId = session!.sub;
  const source = body.source || 'ads_scanner';
  const created: string[] = [];
  const skipped: string[] = [];
  for (const it of body.items) {
    if (!it.advertiserId || !it.advertiserName) continue;
    try {
      await prisma.spyAdvertiser.create({
        data: {
          advertiserId: it.advertiserId,
          advertiserName: it.advertiserName,
          country: it.country || null,
          source,
          addedBy: userId,
        },
      });
      created.push(it.advertiserId);
    } catch {
      skipped.push(it.advertiserId);
    }
  }
  return NextResponse.json({ ok: true, created, skipped });
}

export async function DELETE(req: NextRequest) {
  const _gate = await checkFeatureApi('metaspy.spy-hub');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const id = req.nextUrl.searchParams.get('id');
  const clearAll = req.nextUrl.searchParams.get('all') === '1';
  if (clearAll) {
    const r = await prisma.spyAdvertiser.deleteMany({});
    return NextResponse.json({ ok: true, deleted: r.count });
  }
  if (id) {
    await prisma.spyAdvertiser.delete({ where: { id } });
    return NextResponse.json({ ok: true, deleted: 1 });
  }
  const body = await req.json().catch(() => null) as { ids?: string[] } | null;
  if (body?.ids?.length) {
    const r = await prisma.spyAdvertiser.deleteMany({ where: { id: { in: body.ids } } });
    return NextResponse.json({ ok: true, deleted: r.count });
  }
  return NextResponse.json({ ok: false, error: 'missing id/ids/all' }, { status: 400 });
}
