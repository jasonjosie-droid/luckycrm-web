import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getSession, signSession, setSessionCookie, elevatedSession, ELEVATION_MS, hasWsRole, type Session } from '@/lib/auth';
import { verifyTotp, decryptSecret, encryptSecret, generateSecretBase32, otpauthUrl } from '@/lib/totp';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

// Opaque: to anyone who is not eligible this endpoint 404s, as if it does not
// exist (feature-hiding 404 kept for now — flip to 403 is Block 3 · D465).
// D468 (Block 2b): eligibility = any FOUNDER (was the User.isSystem holder). The
// per-user step-up 2FA secret (`systemStepUpSecret`, @map column renamed in
// Block 5) stays — each Founder enrolls on first use.
async function requireFounderUser(session: Session | null) {
  if (!session) return null;
  if (!(await hasWsRole(session, 'FOUNDER'))) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.sub },
    select: { id: true, email: true, systemStepUpSecret: true },
  });
  return user ?? null;
}

// GET → enrollment status. If not yet enrolled, returns a fresh pending secret the
// client displays (QR) and echoes back on POST to confirm.
export async function GET() {
  const session = await getSession();
  const user = await requireFounderUser(session);
  if (!user) {
    return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  }
  if (user.systemStepUpSecret) return NextResponse.json({ ok: true, enrolled: true });
  const secret = generateSecretBase32();
  return NextResponse.json({ ok: true, enrolled: false, secret, otpauth: otpauthUrl(secret, user.email, 'Lucky CRM · Elevated') });
}

// POST { code, secret? } → verify step-up TOTP, enroll on first use, then elevate the
// current session (ephemeral isElevated=true for ELEVATION_MS).
export async function POST(req: Request) {
  const session = await getSession();
  const user = await requireFounderUser(session);
  if (!user || !session) {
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
  if (!session?.isElevated) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  // Strip the ephemeral elevation claims — back to a plain session.
  const { _elevExp, ...rest } = session;
  void _elevExp;
  const token = await signSession({ ...rest, isElevated: false });
  await setSessionCookie(token);
  await audit(session, { action: 'AUTH.STEP_DOWN', target: 'user', targetId: session.sub, ip: ipFromRequest(req) });
  return NextResponse.json({ ok: true, locked: true });
}
