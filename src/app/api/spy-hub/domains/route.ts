// SpyHub domains — CRUD API. Auth: view/trigger role.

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
  const items = await prisma.spyDomain.findMany({
    where: q ? { domain: { contains: q, mode: 'insensitive' } } : undefined,
    orderBy: { createdAt: 'desc' },
    take: 500,
  });
  return NextResponse.json({ ok: true, items });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  const auth = checkCrawlApiRole('trigger', session);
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
  const session = await getSession();
  const auth = checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const id = req.nextUrl.searchParams.get('id');
  const clearAll = req.nextUrl.searchParams.get('all') === '1';
  if (clearAll) {
    const r = await prisma.spyDomain.deleteMany({});
    return NextResponse.json({ ok: true, deleted: r.count });
  }
  if (!id) return NextResponse.json({ ok: false, error: 'missing id' }, { status: 400 });
  await prisma.spyDomain.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
