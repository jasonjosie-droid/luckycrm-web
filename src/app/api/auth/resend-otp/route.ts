import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { emailConfigured, sendEmail, buildOtpEmail } from '@/lib/email';
import { generateOtp, hashOtp, OTP_TTL_MS, OTP_RESEND_COOLDOWN_MS } from '@/lib/otp';
import { auditAnon, ipFromRequest } from '@/lib/audit';
import { rateLimitCheck, ipFromHeaders } from '@/lib/rate-limit';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const ip = ipFromRequest(req);
  const rlKey = `resend-otp|${ipFromHeaders(req)}`;
  const rl = rateLimitCheck(rlKey, { limit: 5, windowMs: 15 * 60 * 1000 });
  if (!rl.ok) return NextResponse.json({ ok: false, error: 'rate-limited', resetInSec: Math.ceil(rl.resetIn / 1000) }, { status: 429 });

  const body = await req.json().catch(() => ({}));
  const email = String(body?.email || '').trim().toLowerCase();
  if (!email) return NextResponse.json({ ok: false, error: 'missing-email' }, { status: 400 });

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, emailVerified: true, status: true } });
  if (user?.emailVerified) {
    return NextResponse.json({ ok: true, alreadyVerified: true, message: 'Email đã xác thực. Đăng nhập tại /login.' }, { status: 200 });
  }
  // Anti-enumeration for non-existent / inactive: respond 202 silently
  if (!user || user.status !== 'ACTIVE') {
    return NextResponse.json({ ok: true, message: 'Nếu email hợp lệ và chưa verify, OTP mới đã được gửi.' }, { status: 202 });
  }

  const recent = await prisma.emailOtp.findFirst({
    where: { userId: user.id, purpose: 'signup', createdAt: { gt: new Date(Date.now() - OTP_RESEND_COOLDOWN_MS) } },
    orderBy: { createdAt: 'desc' },
  });
  if (recent) {
    const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (Date.now() - recent.createdAt.getTime())) / 1000);
    return NextResponse.json({ ok: false, error: 'cooldown', waitSec }, { status: 429 });
  }

  if (!emailConfigured()) {
    return NextResponse.json({ ok: false, error: 'email-not-configured' }, { status: 503 });
  }

  const otp = generateOtp();
  const otpHash = await hashOtp(otp);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  await prisma.emailOtp.create({ data: { userId: user.id, otpHash, purpose: 'signup', expiresAt } });

  const mail = buildOtpEmail({ otp, purpose: 'signup', ttlMinutes: 10 });
  const sent = await sendEmail({ to: email, subject: mail.subject, html: mail.html, text: mail.text });
  await auditAnon('AUTH.RESEND_OTP', { email, userId: user.id, emailSent: sent.ok }, ip);

  return NextResponse.json({ ok: true, message: 'OTP mới đã được gửi.' }, { status: 202 });
}
