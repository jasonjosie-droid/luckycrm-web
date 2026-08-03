// Traffic batches — CRUD (list, create, delete).

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const _gate = await checkFeatureApi('metaspy.traffic-analysis');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const batches = await prisma.trafficBatch.findMany({
    orderBy: { updatedAt: 'desc' },
    take: 100,
  });
  return NextResponse.json({ ok: true, items: batches });
}

export async function POST(req: NextRequest) {
  const _gate = await checkFeatureApi('metaspy.traffic-analysis');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const body = await req.json().catch(() => null) as { name?: string; domains?: string[] } | null;
  if (!body?.name) return NextResponse.json({ ok: false, error: 'missing name' }, { status: 400 });
  const domains = Array.isArray(body.domains)
    ? [...new Set(body.domains.map((d) => String(d).trim().toLowerCase()).filter(Boolean))]
    : [];
  const batch = await prisma.trafficBatch.create({
    data: { name: body.name, domains: domains as unknown as object, createdBy: auth.sub },
  });
  return NextResponse.json({ ok: true, batch });
}

export async function DELETE(req: NextRequest) {
  const _gate = await checkFeatureApi('metaspy.traffic-analysis');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const id = req.nextUrl.searchParams.get('id');
  const clearAll = req.nextUrl.searchParams.get('all') === '1';
  if (clearAll) {
    // C4-partial: TrafficBatch stays shared/global per Jason's decision, but
    // "wipe all batches platform-wide" is a SYSTEM-only destructive op — a
    // regular trigger-tier user must not be able to nuke every tenant's work.
    if (!session?.isSystem) {
      return NextResponse.json({ ok: false, error: 'system-only' }, { status: 403 });
    }
    const r = await prisma.trafficBatch.deleteMany({});
    return NextResponse.json({ ok: true, deleted: r.count });
  }
  if (!id) return NextResponse.json({ ok: false, error: 'missing id' }, { status: 400 });
  await prisma.trafficBatch.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
