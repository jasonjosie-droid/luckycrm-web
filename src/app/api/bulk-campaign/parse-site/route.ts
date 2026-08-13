// POST /api/bulk-campaign/parse-site { domain } — pre-parse site để user review sitelinks/brand trước khi Generate.

import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { parseSite } from '@/lib/bulk-campaign/site-parser';
import { checkBlacklistedDomain } from '@/lib/offers/blacklist-check';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  const _gate = await checkFeatureApi('campaigns.bulk-generator');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const body = await req.json();
  if (!body?.domain) return NextResponse.json({ ok: false, error: 'missing domain' }, { status: 400 });

  // IA/N4a · CHẶN blacklist TRƯỚC khi parseSite (không gọi upstream nếu domain
  // đã bị chặn — tiết kiệm cả rate limit + time). Session không null vì
  // checkCrawlApiRole đã pass.
  if (session) {
    const hit = await checkBlacklistedDomain(session, String(body.domain));
    if (hit) {
      return NextResponse.json(
        { ok: false, error: 'blacklisted', offerName: hit.offerName, reason: hit.reason, blockedDomains: [hit.domain] },
        { status: 409 },
      );
    }
  }

  try {
    const site = await parseSite(String(body.domain));
    return NextResponse.json({ ok: true, site });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 500 });
  }
}
