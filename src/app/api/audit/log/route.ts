import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { rateLimitCheck, ipFromHeaders } from '@/lib/rate-limit';

// Client-driven audit log entry. Restricted to a small whitelist so this
// endpoint can never become a general-purpose insert vector. Currently used
// by Phase C dashboard <TrackPageView> to count daily-active founders KPI
// (PLAN §15.1 · P22). Rate-limited per user+IP: 10/min covers legit page
// hops + browser back/forward but blocks a spammy loop.
const ALLOWED_ACTIONS = new Set([
  'dashboard.view',
  // Analytics Hub Phase B · FIX-P5 · one action per tab (7).
  'analytics-hub.net-profit.view',
  'analytics-hub.commission.view',
  'analytics-hub.total-pay.view',
  'analytics-hub.total-ads.view',
  // D215 · HF-BONUS-SURFACE · 'analytics-hub.budget-ring.view' đã xoá.
  'analytics-hub.expense.view',
  'analytics-hub.top-projects.view',
  // Analytics Hub Phase C · FIX-P5 · 5 slug/pages beyond the hub itself.
  'campaigns.strategy-matrix.view',
  'campaigns.strategy-matrix.cell_drill',
  'accounts.cid-risk.view',
  'hr.employees.tasks.view',
  'hr.employees.activity.view',
]);

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: 'unauth' }, { status: 401 });

  const ip = ipFromHeaders(req);
  const rl = rateLimitCheck(`audit-log|${session.sub}|${ip}`, { windowMs: 60_000, limit: 10 });
  if (!rl.ok) {
    return NextResponse.json(
      { ok: false, error: 'rate_limit' },
      { status: 429, headers: { 'Retry-After': String(Math.ceil(rl.resetIn / 1000)) } },
    );
  }

  let body: unknown;
  try { body = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: 'bad_json' }, { status: 400 }); }

  const action = typeof (body as { action?: unknown })?.action === 'string'
    ? (body as { action: string }).action
    : '';
  if (!ALLOWED_ACTIONS.has(action)) {
    return NextResponse.json({ ok: false, error: 'action_not_allowed' }, { status: 400 });
  }

  const rawMeta = (body as { meta?: unknown })?.meta;
  const meta = rawMeta && typeof rawMeta === 'object' ? rawMeta : {};
  const referer = req.headers.get('referer') ?? null;

  await prisma.auditLog.create({
    data: {
      userId: session.sub,
      userEmail: session.email,
      action,
      metaJson: JSON.stringify({ ...meta, referer }),
      ipAddress: ip,
    },
  });

  return NextResponse.json({ ok: true });
}
