// POST /api/bulk-campaign/parse-site { domain } — pre-parse site để user review sitelinks/brand trước khi Generate.

import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { parseSite } from '@/lib/bulk-campaign/site-parser';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  const session = await getSession();
  const auth = checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const body = await req.json();
  if (!body?.domain) return NextResponse.json({ ok: false, error: 'missing domain' }, { status: 400 });
  try {
    const site = await parseSite(String(body.domain));
    return NextResponse.json({ ok: true, site });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
