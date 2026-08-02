import { NextResponse } from 'next/server';
import { checkMastermindApi } from '@/lib/auth';
import { VIEW_MODE_COOKIE, isViewMode } from '@/lib/view-mode';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Set the active data lens. System-identity only (checkMastermindApi 404s otherwise),
// so a plain user can never plant the cookie — and even if one existed, getViewMode
// ignores it for a non-elevated session.
export async function POST(req: Request) {
  const gate = await checkMastermindApi();
  if (gate instanceof Response) return gate;

  const body = await req.json().catch(() => ({}));
  const mode = String(body?.mode || '');
  if (!isViewMode(mode)) {
    return NextResponse.json({ ok: false, error: 'bad-mode' }, { status: 400 });
  }

  const res = NextResponse.json({ ok: true, mode });
  res.cookies.set(VIEW_MODE_COOKIE, mode, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
