import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getSession, signSession, setSessionCookie, elevatedSession, ELEVATION_MS } from '@/lib/auth';
import { verifyTotp, decryptSecret, encryptSecret, generateSecretBase32, otpauthUrl } from '@/lib/totp';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

// Opaque: to anyone who is not a system-identity holder this endpoint 404s, as if
// it does not exist. Only User.isSystem (DB, never in the JWT) may use it.

async function requireSysUser(session: { sub: number } | null) {
  if (!session) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    select: { id: true, email: true, isSystem: true, systemStepUpSecret: true },
  });
  return user?.isSystem ? user : null;
}

// GET → enrollment status. If not yet enrolled, returns a fresh pending secret the
// client displays (QR) and echoes back on POST to confirm.
export async function GET() {
  const session = await getSession();
  const user = await requireSysUser(session);
  if (!user) {
    // audit-wave-3 F-31: logged-in non-SYSTEM probe → tripwire alert.
    if (session) {
      const { recordProbe } = await import('@/lib/access-alert');
      await recordProbe(session, { kind: 'RESTRICTED_ROUTE', target: '/api/settings/identity-reveal' });
    }
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  if (user.systemStepUpSecret) return NextResponse.json({ ok: true, enrolled: true });
  const secret = generateSecretBase32();
  return NextResponse.json({ ok: true, enrolled: false, secret, otpauth: otpauthUrl(secret, user.email, 'Lucky CRM · SYS') });
}

// POST { code, secret? } → verify step-up TOTP, enroll on first use, then elevate the
// current session (ephemeral isSystem=true for ELEVATION_MS).
export async function POST(req: Request) {
  const session = await getSession();
  const user = await requireSysUser(session);
  if (!user || !session) {
    // audit-wave-3 F-31: logged-in non-SYSTEM POST probe → tripwire alert.
    if (session) {
      const { recordProbe } = await import('@/lib/access-alert');
      await recordProbe(session, { kind: 'RESTRICTED_ROUTE', target: '/api/settings/identity-reveal' });
    }
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const code = String(body?.code || '').trim();
  if (!code) return NextResponse.json({ ok: false, error: 'code-required' }, { status: 400 });

  const secretB32 = user.systemStepUpSecret ? decryptSecret(user.systemStepUpSecret) : String(body?.secret || '').trim();
  if (!secretB32) return NextResponse.json({ ok: false, error: 'no-secret' }, { status: 400 });
  if (!verifyTotp(secretB32, code)) {
    await audit(session, { action: 'AUTH.STEP_UP_FAIL', target: 'user', targetId: user.id, ip: ipFromRequest(req) });
    return NextResponse.json({ ok: false, error: 'invalid-code' }, { status: 401 });
  }

  // Persist the secret on first successful enrollment (encrypted, like totpSecret).
  if (!user.systemStepUpSecret) {
    await prisma.user.update({ where: { id: user.id }, data: { systemStepUpSecret: encryptSecret(secretB32) } });
  }

  const token = await signSession(elevatedSession(session));
  await setSessionCookie(token);
  await audit(session, { action: 'AUTH.STEP_UP', target: 'user', targetId: user.id, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, elevated: true, expiresInMs: ELEVATION_MS });
}

// DELETE → lock: drop the elevation immediately (re-sign the session with the elevated
// flag stripped) without waiting for the ELEVATION_MS window to lapse. Only a session
// that is CURRENTLY elevated can lock; anyone else 404s (opaque).
export async function DELETE(req: Request) {
  const session = await getSession();
  if (!session?.isSystem) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  // Strip the ephemeral elevation claims — back to a plain session.
  const { _elevExp, ...rest } = session;
  void _elevExp;
  const token = await signSession({ ...rest, isSystem: false });
  await setSessionCookie(token);
  await audit(session, { action: 'AUTH.STEP_DOWN', target: 'user', targetId: session.sub, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, locked: true });
}
