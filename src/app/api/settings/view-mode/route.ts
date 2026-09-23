import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { checkElevatedApi } from '@/lib/auth';
import { VIEW_MODE_COOKIE, isViewMode, type ViewMode } from '@/lib/view-mode';
import { logViewModeSwitch } from '@/lib/audit/mastermind-events';
import { invalidateDashboardUser } from '@/lib/dashboard/cache-invalidator';
import { ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Set the active data lens. System-identity only (checkElevatedApi 404s otherwise),
// so a plain user can never plant the cookie — and even if one existed, getViewMode
// ignores it for a non-elevated session.
export async function POST(req: Request) {
  const gate = await checkElevatedApi();
  if (gate instanceof Response) return gate;
  const session = gate;

  const body = await req.json().catch(() => ({}));
  const mode = String(body?.mode || '');
  if (!isViewMode(mode)) {
    return NextResponse.json({ ok: false, error: 'bad-mode' }, { status: 400 });
  }

  // Dashboard v1 patch P8 · audit + private Telegram alert on every viewmode
  // switch (SYSTEM elevation lens is a super-power — hijack detection surface).
  const cookieJar = await cookies();
  const prev = cookieJar.get(VIEW_MODE_COOKIE)?.value;
  const from: ViewMode = isViewMode(prev ?? '') ? (prev as ViewMode) : 'all';
  await logViewModeSwitch(session, from, mode, ipFromRequest(req)).catch(() => {});
  invalidateDashboardUser(session.sub);

  const res = NextResponse.json({ ok: true, mode });
  res.cookies.set(VIEW_MODE_COOKIE, mode, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
