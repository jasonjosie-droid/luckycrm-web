import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { rateLimitCheck, ipFromHeaders } from '@/lib/rate-limit';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
import { isTimeframe } from '@/lib/dashboard/timeframe';
import type { TopProjectsMode } from '@/lib/dashboard/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Dashboard v1 · JSON payload endpoint (PLAN §6.B.3).
// Rate limit: 60 req/user+IP per hour (patch P7 · converted to actual
// rate-limit.ts signature { windowMs, limit }).
// Membership gate: fetchDashboardData throws MembershipInactiveError inside
// buildContext when the session's membership is missing/revoked → 403.

const WINDOW_MS = 60 * 60 * 1000; // 1 hour
const LIMIT = 60;

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }

  const ip = ipFromHeaders(req);
  const rl = rateLimitCheck(`dash-v1|${session.sub}|${ip}`, { windowMs: WINDOW_MS, limit: LIMIT });
  if (!rl.ok) {
    const retrySec = Math.ceil(rl.resetIn / 1000);
    return NextResponse.json(
      { ok: false, error: 'rate_limited', retryAfterSec: retrySec },
      { status: 429, headers: { 'Retry-After': String(retrySec) } },
    );
  }

  const url = new URL(req.url);
  const tfRaw = url.searchParams.get('tf') || '4W';
  const tpRaw = url.searchParams.get('tp_mode') || 'agg';
  const timeframe = isTimeframe(tfRaw) ? tfRaw : '4W';
  const tpMode: TopProjectsMode = tpRaw === 'detail' ? 'DETAIL_REF' : 'AGGREGATE_DOMAIN';

  try {
    const data = await fetchDashboardData(session, timeframe, tpMode);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    if (err instanceof MembershipInactiveError) {
      return NextResponse.json(
        { ok: false, error: 'MEMBERSHIP_INACTIVE' },
        { status: 403 },
      );
    }
    console.error('[dashboard-v1] fetch failed', err);
    return NextResponse.json({ ok: false, error: 'internal' }, { status: 500 });
  }
}
