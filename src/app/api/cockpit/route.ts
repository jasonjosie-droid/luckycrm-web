import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { rateLimitCheck, ipFromHeaders } from '@/lib/rate-limit';
import { fetchCockpitData, MembershipInactiveError } from '@/lib/cockpit/fetch-data';
import { parseTimeframeParam } from '@/lib/dashboard/timeframe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Project cockpit · JSON payload endpoint (PLAN §4-PhaseD bước 15b).
// URL params:
//   ?p=<offerId>          → BẮT BUỘC (AffiliateOffer cha) — tên param `p` giữ nguyên
//                            deep-link đã chia sẻ.
//   ?r=<refId>            → tuỳ chọn (AffiliateOffer con thuộc cha) — vắng = tổng offer
//   ?tf/?from/?to/?tfy    → dùng parseTimeframeParam của timeframe-v2
//
// Rate limit: cùng luật với /api/dashboard/v1 (60 req/hour/user+ip).
// Membership gate: fetchCockpitData throws MembershipInactiveError → 403.
// 🟥 fetch-data.ts đã maskPayload TRƯỚC khi trả — endpoint KHÔNG mask lại (mask
// hai lớp là ca "dấu 1 chỗ, quên chỗ khác").

const WINDOW_MS = 60 * 60 * 1000;
const LIMIT = 60;

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }

  const ip = ipFromHeaders(req);
  const rl = rateLimitCheck(`cockpit|${session.sub}|${ip}`, { windowMs: WINDOW_MS, limit: LIMIT });
  if (!rl.ok) {
    const retrySec = Math.ceil(rl.resetIn / 1000);
    return NextResponse.json(
      { ok: false, error: 'rate_limited', retryAfterSec: retrySec },
      { status: 429, headers: { 'Retry-After': String(retrySec) } },
    );
  }

  const url = new URL(req.url);
  const rawP = url.searchParams.get('p');
  // IA/N0 (2026-08-12): local var `projectId` → `offerId`. Query param `p=`
  // (URL contract) GIỮ NGUYÊN; error token `bad_project_id` GIỮ NGUYÊN
  // (đã có consumer bên client dựa `.startsWith(...)`).
  const offerId = rawP ? Number(rawP) : NaN;
  if (!Number.isFinite(offerId) || offerId <= 0) {
    return NextResponse.json({ ok: false, error: 'bad_project_id' }, { status: 400 });
  }
  const rawR = url.searchParams.get('r');
  let refId: number | null = null;
  if (rawR != null && rawR !== '') {
    const parsed = Number(rawR);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return NextResponse.json({ ok: false, error: 'bad_ref_id' }, { status: 400 });
    }
    refId = parsed;
  }
  const { timeframe } = parseTimeframeParam(url.searchParams);

  try {
    const data = await fetchCockpitData(session, { offerId, refId, timeframe });
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    if (err instanceof MembershipInactiveError) {
      return NextResponse.json(
        { ok: false, error: 'MEMBERSHIP_INACTIVE' },
        { status: 403 },
      );
    }
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith('COCKPIT_PROJECT_NOT_FOUND')) {
      return NextResponse.json({ ok: false, error: 'project_not_found' }, { status: 404 });
    }
    if (msg.startsWith('COCKPIT_REF_NOT_IN_PROJECT')) {
      return NextResponse.json({ ok: false, error: 'ref_not_in_project' }, { status: 400 });
    }
    console.error('[cockpit] fetch failed', err);
    return NextResponse.json({ ok: false, error: 'internal' }, { status: 500 });
  }
}
