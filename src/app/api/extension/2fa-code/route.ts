// POST /api/extension/2fa-code — server-computed TOTP (NTP-synced time).
// Dual auth: device-token (LPP) OR authenticated session (LKCRM UI tester).
// Response: { ok, code, remainingSeconds, serverUnixSec, matchedEmail, source }.
// TOTP secret KHÔNG rời server (Option C — Jason 2026-08-01).

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { checkDeviceToken, getSession } from '@/lib/auth';
import { totpAt } from '@/lib/totp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS() { return new NextResponse(null, { status: 204 }); }

export async function POST(req: Request) {
  const hasDeviceToken = checkDeviceToken(req);
  const session = hasDeviceToken ? null : await getSession();
  if (!hasDeviceToken && !session) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({})) as {
    email?: string; profileName?: string; mailResourceId?: number;
  };
  const email = String(body.email || '').trim().toLowerCase();
  const profileName = String(body.profileName || '').trim();
  const mailResourceId = Number(body.mailResourceId) || 0;

  if (!email && !profileName && !mailResourceId) {
    return NextResponse.json({ ok: false, error: 'missing-lookup-params' }, { status: 400 });
  }

  type Row = { id: number; email: string; profileName: string | null; totpSecret: string | null };
  let row: Row | null = null;
  let source: 'id' | 'email' | 'profileName' = 'email';
  if (mailResourceId) {
    row = await prisma.mailResource.findUnique({
      where: { id: mailResourceId },
      select: { id: true, email: true, profileName: true, totpSecret: true },
    });
    source = 'id';
  }
  if (!row && email) {
    row = await prisma.mailResource.findUnique({
      where: { email },
      select: { id: true, email: true, profileName: true, totpSecret: true },
    });
    source = 'email';
  }
  if (!row && profileName) {
    row = await prisma.mailResource.findFirst({
      where: { profileName },
      select: { id: true, email: true, profileName: true, totpSecret: true },
    });
    source = 'profileName';
  }

  if (!row) {
    return NextResponse.json({
      ok: false, error: 'not-found',
      triedEmail: email || null, triedProfile: profileName || null,
    }, { status: 404 });
  }
  if (!row.totpSecret) {
    return NextResponse.json({
      ok: false, error: 'no-secret', matchedEmail: row.email,
    }, { status: 404 });
  }

  let code: string;
  try {
    const nowMs = Date.now();
    code = totpAt(row.totpSecret, nowMs);
  } catch (err) {
    return NextResponse.json({
      ok: false, error: 'compute-fail', detail: String((err as Error).message || err),
      matchedEmail: row.email,
    }, { status: 500 });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const remainingSeconds = 30 - (nowSec % 30);

  return NextResponse.json({
    ok: true,
    code,
    remainingSeconds,
    serverUnixSec: nowSec,
    matchedEmail: row.email,
    source,
  });
}
