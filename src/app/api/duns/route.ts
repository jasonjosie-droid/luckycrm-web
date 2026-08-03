// GET /api/duns?q=CompanyName&country=US   — search UPIK + save + return
// GET /api/duns?list=1&country=US          — list cached records
// Auth: crawl.view.

import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { searchDuns, saveMatches } from '@/lib/util/duns-search';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await getSession();
  const auth = await checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const url = new URL(req.url);
  const q = url.searchParams.get('q');
  const country = url.searchParams.get('country') || undefined;
  const list = url.searchParams.get('list') === '1';

  if (list) {
    const records = await prisma.dunsRecord.findMany({
      where: country ? { country } : {},
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    return NextResponse.json({ ok: true, records });
  }

  if (!q) return NextResponse.json({ ok: false, error: 'missing q' }, { status: 400 });
  const matches = await searchDuns(q, country);
  if (matches.length) await saveMatches(matches);
  return NextResponse.json({ ok: true, matches });
}
