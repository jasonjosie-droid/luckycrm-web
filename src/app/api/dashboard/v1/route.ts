import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { rateLimitCheck, ipFromHeaders } from '@/lib/rate-limit';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
import { parseTimeframeParam } from '@/lib/dashboard/timeframe';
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
  const rl = rateLimitCheck(`dashboard-v1|${session.sub}|${ip}`, { windowMs: WINDOW_MS, limit: LIMIT });
  if (!rl.ok) {
    const retrySec = Math.ceil(rl.resetIn / 1000);
    return NextResponse.json(
      { ok: false, error: 'rate_limited', retryAfterSec: retrySec },
      { status: 429, headers: { 'Retry-After': String(retrySec) } },
    );
  }

  const url = new URL(req.url);
  const tpRaw = url.searchParams.get('tp_mode') || 'agg';
  // B0.1 (2026-08-07 · timeframe v2) — parseTimeframeParam hiểu ?tf/?from/?to/?tfy,
  // trả TimeframeInput (preset hoặc custom object). fetchDashboardData nới
  // signature nhận cả 2 (Ctx.timeframe: TimeframeInput). Fallback 'MTD' khi trống (§HF-2 · V5).
  const { timeframe } = parseTimeframeParam(url.searchParams);
  const tpMode: TopProjectsMode = tpRaw === 'detail' ? 'DETAIL_REF' : 'AGGREGATE_DOMAIN';
  // Phase D (2026-08-07) — cờ so-sánh kỳ trước. CHỈ '1' → true; mọi giá trị
  // khác (kể cả '0'/'true'/'yes'/rác) → false. Deep-link-schema dùng cùng luật.
  const compare = url.searchParams.get('cmp') === '1';

  try {
    const data = await fetchDashboardData(session, timeframe, tpMode, compare);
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
