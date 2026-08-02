import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { verifyOtpHash } from '@/lib/otp';
import { signSession, setSessionCookie } from '@/lib/auth';
import { audit, auditAnon, ipFromRequest } from '@/lib/audit';
import { rateLimitCheck, ipFromHeaders } from '@/lib/rate-limit';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const ip = ipFromRequest(req);
  const rlKey = `verify-otp|${ipFromHeaders(req)}`;
  const rl = rateLimitCheck(rlKey, { limit: 20, windowMs: 15 * 60 * 1000 });
  if (!rl.ok) return NextResponse.json({ ok: false, error: 'rate-limited', resetInSec: Math.ceil(rl.resetIn / 1000) }, { status: 429 });

  const body = await req.json().catch(() => ({}));
  const email = String(body?.email || '').trim().toLowerCase();
  const otp = String(body?.otp || '').trim();
  if (!email || !otp) return NextResponse.json({ ok: false, error: 'missing-fields' }, { status: 400 });
  if (!/^\d{6}$/.test(otp)) return NextResponse.json({ ok: false, error: 'invalid-otp-format' }, { status: 400 });

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, name: true, role: true, employeeId: true, emailVerified: true, isMastermind: true, status: true },
  });
  if (!user) {
    await auditAnon('AUTH.VERIFY_OTP_FAIL', { email, reason: 'no-user' }, ip);
    return NextResponse.json({ ok: false, error: 'invalid' }, { status: 401 });
  }
  if (user.status !== 'ACTIVE') return NextResponse.json({ ok: false, error: 'inactive' }, { status: 401 });
  if (user.emailVerified) return NextResponse.json({ ok: true, alreadyVerified: true }, { status: 200 });

  const latest = await prisma.emailOtp.findFirst({
    where: { userId: user.id, purpose: 'signup', consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });
  if (!latest) {
    await auditAnon('AUTH.VERIFY_OTP_FAIL', { email, reason: 'no-active-otp' }, ip);
    return NextResponse.json({ ok: false, error: 'otp-expired-or-missing', hint: 'Yêu cầu OTP mới qua /resend-otp.' }, { status: 401 });
  }

  const match = await verifyOtpHash(otp, latest.otpHash);
  if (!match) {
    await auditAnon('AUTH.VERIFY_OTP_FAIL', { email, reason: 'bad-otp' }, ip);
    return NextResponse.json({ ok: false, error: 'invalid-otp' }, { status: 401 });
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.emailOtp.update({ where: { id: latest.id }, data: { consumedAt: now } }),
    prisma.user.update({ where: { id: user.id }, data: { emailVerified: true, lastLoginAt: now } }),
  ]);

  const session = {
    sub: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    employeeId: user.employeeId,
    // Never elevated at login — step-up only (see /settings/identity-reveal).
    isMastermind: false,
  };
  const token = await signSession(session);
  await setSessionCookie(token);
  await audit(session, { action: 'AUTH.SIGNUP_VERIFIED', target: 'user', targetId: user.id, ip });

  return NextResponse.json({ ok: true, verified: true, redirect: '/limbo' });
}
