// Single batch: GET (batch + TrafficSnapshot per domain), PATCH (add/remove domains), DELETE (remove batch).

import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const _gate = await checkFeatureApi('metaspy.traffic-analysis');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  const batch = await prisma.trafficBatch.findUnique({ where: { id } });
  if (!batch) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
  const domains = (batch.domains as unknown as string[]) || [];
  const snapshots = domains.length
    ? await prisma.trafficSnapshot.findMany({ where: { domain: { in: domains }, period: 'latest' } })
    : [];
  const byDomain = new Map(snapshots.map((s) => [s.domain, s]));
  const items = domains.map((d) => ({
    domain: d,
    snapshot: byDomain.get(d) || null,
  }));
  return NextResponse.json({ ok: true, batch, items });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const _gate = await checkFeatureApi('metaspy.traffic-analysis');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const { id } = await params;
  const body = await req.json().catch(() => null) as { addDomains?: string[]; removeDomains?: string[]; name?: string } | null;
  const batch = await prisma.trafficBatch.findUnique({ where: { id } });
  if (!batch) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
  let domains = new Set((batch.domains as unknown as string[]) || []);
  if (Array.isArray(body?.addDomains)) {
    for (const d of body.addDomains) {
      const dom = String(d).trim().toLowerCase();
      if (dom) domains.add(dom);
    }
  }
  if (Array.isArray(body?.removeDomains)) {
    for (const d of body.removeDomains) domains.delete(String(d).trim().toLowerCase());
  }
  const updated = await prisma.trafficBatch.update({
    where: { id },
    data: {
      domains: [...domains] as unknown as object,
      name: body?.name || batch.name,
    },
  });
  return NextResponse.json({ ok: true, batch: updated });
}
