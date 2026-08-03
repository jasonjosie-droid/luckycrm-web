// Matching record — aggregate AdCreative data cho mỗi domain trong batch (ad days, advertiser, first/last shown).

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
  if (!domains.length) return NextResponse.json({ ok: true, matches: {} });

  const creatives = await prisma.adCreative.findMany({
    where: { domain: { in: domains } },
    select: {
      domain: true, advertiserId: true, advertiserName: true,
      firstShown: true, lastShown: true, daysRunning: true, format: true,
    },
    orderBy: { lastShown: 'desc' },
  });

  // Aggregate per domain
  const matches: Record<string, {
    creatives: number;
    advertisers: string[];
    firstShown: string | null;
    lastShown: string | null;
    maxDaysRunning: number;
    formats: string[];
  }> = {};
  for (const d of domains) matches[d] = { creatives: 0, advertisers: [], firstShown: null, lastShown: null, maxDaysRunning: 0, formats: [] };
  for (const c of creatives) {
    if (!c.domain) continue;
    const m = matches[c.domain];
    if (!m) continue;
    m.creatives += 1;
    if (c.advertiserName && !m.advertisers.includes(c.advertiserName)) m.advertisers.push(c.advertiserName);
    if (c.format && !m.formats.includes(c.format)) m.formats.push(c.format);
    if (c.firstShown && (!m.firstShown || c.firstShown < new Date(m.firstShown))) m.firstShown = c.firstShown.toISOString();
    if (c.lastShown && (!m.lastShown || c.lastShown > new Date(m.lastShown))) m.lastShown = c.lastShown.toISOString();
    if ((c.daysRunning ?? 0) > m.maxDaysRunning) m.maxDaysRunning = c.daysRunning ?? 0;
  }
  return NextResponse.json({ ok: true, matches });
}
