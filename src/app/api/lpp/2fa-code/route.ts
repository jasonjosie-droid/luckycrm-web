// POST /api/lpp/2fa-code — server-computed TOTP (NTP-synced time). Migrated
// from /api/extension/2fa-code (P1e.2 2026-08-03). Dual auth: LppToken Bearer
// (per-user, from LPP client) OR web session (LKCRM UI tester).
// TOTP secret KHÔNG rời server (Option C — Jason 2026-08-01).

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { resolveLppToken, touchLppTokenTelemetry } from '@/lib/lpp-auth';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { ipFromHeaders } from '@/lib/rate-limit';
import { totpAt } from '@/lib/totp';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function OPTIONS() { return new NextResponse(null, { status: 204 }); }

export async function POST(req: Request) {
  const lpp = await resolveLppToken(req);
  const session = lpp.authenticated ? null : await getSession();
  if (!lpp.authenticated && !session) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }
  if (lpp.authenticated) touchLppTokenTelemetry(lpp.tokenId, ipFromHeaders(req));

  const body = await req.json().catch(() => ({})) as {
    email?: string; profileName?: string; mailResourceId?: number;
  };
  const email = String(body.email || '').trim().toLowerCase();
  const profileName = String(body.profileName || '').trim();
  const mailResourceId = Number(body.mailResourceId) || 0;

  if (!email && !profileName && !mailResourceId) {
    return NextResponse.json({ ok: false, error: 'missing-lookup-params' }, { status: 400 });
  }

  type Row = { id: number; email: string; profileName: string | null; totpSecret: string | null; workspaceId: number };
  let row: Row | null = null;
  let source: 'id' | 'email' | 'profileName' = 'email';
  if (mailResourceId) {
    row = await prisma.mailResource.findUnique({
      where: { id: mailResourceId },
      select: { id: true, email: true, profileName: true, totpSecret: true, workspaceId: true },
    });
    source = 'id';
  }
  if (!row && email) {
    row = await prisma.mailResource.findUnique({
      where: { email },
      select: { id: true, email: true, profileName: true, totpSecret: true, workspaceId: true },
    });
    source = 'email';
  }
  if (!row && profileName) {
    row = await prisma.mailResource.findFirst({
      where: { profileName },
      select: { id: true, email: true, profileName: true, totpSecret: true, workspaceId: true },
    });
    source = 'profileName';
  }

  if (!row) {
    return NextResponse.json({
      ok: false, error: 'not-found',
      triedEmail: email || null, triedProfile: profileName || null,
    }, { status: 404 });
  }

  // go-live-3f X0 (2026-08-03): workspace boundary check. LPP token can only fetch
  // TOTP for MailResource in the SAME workspace as the token. Session path checks
  // active workspace for EVERY session — elevated included (D464 · HF-1: no elevated
  // bypass). Cross-tenant isolation stays 404 so existence is not revealed (D465).
  if (lpp.authenticated) {
    if (row.workspaceId !== lpp.workspaceId) {
      return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
    }
  } else if (session) {
    const activeWs = (await resolveEffectiveWorkspaceId(session)).wsId;
    if (!activeWs || row.workspaceId !== activeWs) {
      return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
    }
  }

  if (!row.totpSecret) {
    return NextResponse.json({
      ok: false, error: 'no-secret', matchedEmail: row.email,
    }, { status: 404 });
  }

  let code: string;
  try {
    code = totpAt(row.totpSecret, Date.now());
  } catch (err) {
    return NextResponse.json({
      ok: false, error: 'compute-fail', detail: String((err as Error).message || err),
      matchedEmail: row.email,
    }, { status: 500 });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  return NextResponse.json({
    ok: true,
    code,
    remainingSeconds: 30 - (nowSec % 30),
    serverUnixSec: nowSec,
    matchedEmail: row.email,
    source,
  });
}
