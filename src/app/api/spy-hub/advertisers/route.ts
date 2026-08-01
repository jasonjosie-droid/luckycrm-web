// SpyHub advertisers — CRUD API. Auth: view/trigger role.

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
  const q = req.nextUrl.searchParams.get('q')?.trim().toLowerCase();
  const items = await prisma.spyAdvertiser.findMany({
    where: q ? { advertiserName: { contains: q, mode: 'insensitive' } } : undefined,
    orderBy: { createdAt: 'desc' },
    take: 500,
  });
  return NextResponse.json({ ok: true, items });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  const auth = checkCrawlApiRole('trigger', session);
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
  const session = await getSession();
  const auth = checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const id = req.nextUrl.searchParams.get('id');
  const clearAll = req.nextUrl.searchParams.get('all') === '1';
  if (clearAll) {
    const r = await prisma.spyAdvertiser.deleteMany({});
    return NextResponse.json({ ok: true, deleted: r.count });
  }
  if (!id) return NextResponse.json({ ok: false, error: 'missing id' }, { status: 400 });
  await prisma.spyAdvertiser.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
