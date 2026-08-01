// Ads Scanner — list scan sessions history.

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
  const limit = Number(req.nextUrl.searchParams.get('limit')) || 50;
  const items = await prisma.adsScanSession.findMany({
    orderBy: { startedAt: 'desc' },
    take: Math.min(limit, 200),
  });
  return NextResponse.json({ ok: true, items });
}
