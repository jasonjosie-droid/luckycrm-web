// GET /api/spy/results?domain=X&advertiserId=Y&onlyOwner=1&limit=100

import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const _gate = await checkFeatureApi('metaspy.spy-hub');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const url = new URL(req.url);
  const domain = url.searchParams.get('domain') || undefined;
  const advertiserId = url.searchParams.get('advertiserId') || undefined;
  const onlyOwner = url.searchParams.get('onlyOwner') === '1';
  const limit = Math.min(Number(url.searchParams.get('limit')) || 100, 500);

  const creatives = await prisma.adCreative.findMany({
    where: {
      ...(domain ? { domain } : {}),
      ...(advertiserId ? { advertiserId } : {}),
      ...(onlyOwner ? { isOwner: true } : {}),
    },
    orderBy: { lastShown: 'desc' },
    take: limit,
  });
  return NextResponse.json({ ok: true, creatives });
}
