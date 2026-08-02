import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { signSession, setSessionCookie, issueChallenge } from '@/lib/auth';
import { audit, auditAnon, ipFromRequest } from '@/lib/audit';
import { isLockedOut, recordAttempt, ipFromHeadersRaw } from '@/lib/login-history';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const ip = ipFromRequest(req);
  const ipRaw = ipFromHeadersRaw(req.headers);
  const userAgent = req.headers.get('user-agent');
  const body = await req.json().catch(() => ({}));
  const { email, password } = body || {};
  if (!email || !password) return NextResponse.json({ ok: false, error: 'missing' }, { status: 400 });

  const lock = await isLockedOut(email, ipRaw);
  if (lock.locked) {
    await recordAttempt(email, ipRaw, userAgent, false, 'locked-out');
    await auditAnon('AUTH.LOGIN_FAIL', { email, reason: 'locked-out' }, ip);
    return NextResponse.json({ ok: false, error: 'account-locked', retryAfterMin: lock.retryAfterMin }, { status: 429 });
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    await recordAttempt(email, ipRaw, userAgent, false, 'user-not-found');
    await auditAnon('AUTH.LOGIN_FAIL', { email, reason: 'no-user' }, ip);
    return NextResponse.json({ ok: false, error: 'invalid' }, { status: 401 });
  }
  if (user.status !== 'ACTIVE') {
    await recordAttempt(email, ipRaw, userAgent, false, 'user-inactive');
    await auditAnon('AUTH.LOGIN_FAIL', { email, reason: 'inactive' }, ip);
    return NextResponse.json({ ok: false, error: 'inactive' }, { status: 401 });
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    await recordAttempt(email, ipRaw, userAgent, false, 'bad-password');
    await auditAnon('AUTH.LOGIN_FAIL', { email, reason: 'bad-password' }, ip);
    return NextResponse.json({ ok: false, error: 'invalid' }, { status: 401 });
  }
  if (!user.emailVerified) {
    await recordAttempt(email, ipRaw, userAgent, false, 'email-unverified');
    await auditAnon('AUTH.LOGIN_FAIL', { email, reason: 'email-unverified' }, ip);
    return NextResponse.json({ ok: false, error: 'email-unverified', hint: 'Xác thực email tại /verify.' }, { status: 401 });
  }

  if (user.totpEnabled) {
    await issueChallenge(user.id);
    return NextResponse.json({ ok: true, twoFactorRequired: true });
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  // A session is never elevated at login — even for a user who may elevate. It starts
  // as a plain member and only gains system access via step-up at /settings/identity-reveal.
  const session = { sub: user.id, email: user.email, role: user.role, name: user.name, employeeId: user.employeeId, isMastermind: false };
  const token = await signSession(session);
  await setSessionCookie(token);
  await recordAttempt(email, ipRaw, userAgent, true, 'ok');
  await audit(session, { action: 'AUTH.LOGIN', target: 'user', targetId: user.id, ip });
  return NextResponse.json({ ok: true });
}
