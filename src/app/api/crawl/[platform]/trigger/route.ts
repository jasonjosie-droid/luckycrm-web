// POST /api/crawl/[platform]/trigger — manual trigger button. Redirect client sang SSE endpoint /api/crawl/[platform] (client tự làm).
// Endpoint này chỉ audit-log việc user bấm trigger — thực thi SSE là ở route chính.
// Nếu muốn "fire and forget" background, dùng route chính với query params.

import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(_req: Request, ctx: { params: Promise<{ platform: string }> }) {
  const { platform } = await ctx.params;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  return NextResponse.json({
    ok: true,
    hint: `Bấm client-side fetch tới /api/crawl/${platform}?limit=... để mở SSE stream.`,
    triggeredBy: auth.sub,
    ts: new Date().toISOString(),
  });
}
