// SpyHub domains — CRUD API. Auth: view/trigger role.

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
  if (q) where.domain = { contains: q, mode: 'insensitive' };
  if (source && source !== 'all') where.source = source;

  const validSort = ['domain', 'source', 'createdAt', 'updatedAt'];
  const orderBy = { [validSort.includes(sortBy) ? sortBy : 'createdAt']: sortDir };

  const [items, total, sourceCounts] = await Promise.all([
    prisma.spyDomain.findMany({ where, orderBy, take: limit, skip }),
    prisma.spyDomain.count({ where }),
    prisma.spyDomain.groupBy({ by: ['source'], _count: { id: true } }),
  ]);
  const counts = Object.fromEntries(sourceCounts.map((c) => [c.source, c._count.id]));
  return NextResponse.json({ ok: true, items, total, sourceCounts: counts });
}

export async function POST(req: NextRequest) {
  const _gate = await checkFeatureApi('metaspy.spy-hub');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const body = await req.json().catch(() => null) as { domains?: string[]; source?: string; notes?: string } | null;
  if (!body?.domains?.length) return NextResponse.json({ ok: false, error: 'missing domains' }, { status: 400 });
  const source = body.source || 'manual';
  const userId = session!.sub;
  const created: string[] = [];
  const skipped: string[] = [];
  for (const d of body.domains) {
    const domain = String(d).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!domain) continue;
    try {
      await prisma.spyDomain.create({ data: { domain, source, notes: body.notes, addedBy: userId } });
      created.push(domain);
    } catch {
      skipped.push(domain);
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
  const source = req.nextUrl.searchParams.get('source');
  if (clearAll) {
    const r = await prisma.spyDomain.deleteMany(source && source !== 'all' ? { where: { source } } : {});
    return NextResponse.json({ ok: true, deleted: r.count });
  }
  if (id) {
    await prisma.spyDomain.delete({ where: { id } });
    return NextResponse.json({ ok: true, deleted: 1 });
  }
  // Bulk delete by ids array in body
  const body = await req.json().catch(() => null) as { ids?: string[] } | null;
  if (body?.ids?.length) {
    const r = await prisma.spyDomain.deleteMany({ where: { id: { in: body.ids } } });
    return NextResponse.json({ ok: true, deleted: r.count });
  }
  return NextResponse.json({ ok: false, error: 'missing id/ids/all' }, { status: 400 });
}
