import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { emailConfigured, sendEmail, buildOtpEmail } from '@/lib/email';
import { generateOtp, hashOtp, OTP_TTL_MS } from '@/lib/otp';
import { auditAnon, ipFromRequest } from '@/lib/audit';
import { rateLimitCheck, ipFromHeaders } from '@/lib/rate-limit';

export const runtime = 'nodejs';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  const ip = ipFromRequest(req);
  const rlKey = `signup|${ipFromHeaders(req)}`;
  const rl = rateLimitCheck(rlKey, { limit: 10, windowMs: 15 * 60 * 1000 });
  if (!rl.ok) return NextResponse.json({ ok: false, error: 'rate-limited', resetInSec: Math.ceil(rl.resetIn / 1000) }, { status: 429 });

  const body = await req.json().catch(() => ({}));
  const email = String(body?.email || '').trim().toLowerCase();
  const password = String(body?.password || '');
  const name = String(body?.name || '').trim();
  const inviteCode = String(body?.inviteCode || '').trim();
  if (!email || !password || !name) return NextResponse.json({ ok: false, error: 'missing-fields' }, { status: 400 });
  if (!inviteCode) return NextResponse.json({ ok: false, error: 'invite-required', hint: 'Signup Lucky CRM cần invite code từ Founder.' }, { status: 403 });
  if (!EMAIL_RE.test(email)) return NextResponse.json({ ok: false, error: 'invalid-email' }, { status: 400 });
  if (password.length < 8) return NextResponse.json({ ok: false, error: 'password-too-short', min: 8 }, { status: 400 });
  if (name.length < 2 || name.length > 60) return NextResponse.json({ ok: false, error: 'invalid-name' }, { status: 400 });

  const invite = await prisma.invite.findUnique({ where: { code: inviteCode } });
  if (!invite) return NextResponse.json({ ok: false, error: 'invite-invalid' }, { status: 403 });
  if (invite.revokedAt) return NextResponse.json({ ok: false, error: 'invite-revoked' }, { status: 410 });
  if (invite.expiresAt < new Date()) return NextResponse.json({ ok: false, error: 'invite-expired' }, { status: 410 });
  if (invite.usedCount >= invite.maxUses) return NextResponse.json({ ok: false, error: 'invite-exhausted' }, { status: 410 });

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true, emailVerified: true } });
  if (existing) {
    if (existing.emailVerified) return NextResponse.json({ ok: false, error: 'email-taken' }, { status: 409 });
    return NextResponse.json({ ok: false, error: 'email-unverified', hint: 'Đã tồn tại tài khoản chưa xác thực. Vào /verify để nhập OTP hoặc /resend-otp.' }, { status: 409 });
  }

  if (!emailConfigured()) {
    return NextResponse.json({ ok: false, error: 'email-not-configured', hint: 'Server admin chưa set RESEND_API_KEY.' }, { status: 503 });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const otp = generateOtp();
  const otpHash = await hashOtp(otp);
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);

  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      name,
      role: 'MEMBER',
      emailVerified: false,
      status: 'ACTIVE',
      emailOtps: { create: { otpHash, purpose: 'signup', expiresAt } },
    },
    select: { id: true },
  });

  const mail = buildOtpEmail({ otp, purpose: 'signup', ttlMinutes: 10 });
  const sent = await sendEmail({ to: email, subject: mail.subject, html: mail.html, text: mail.text });
  await auditAnon('AUTH.SIGNUP', { email, userId: user.id, emailSent: sent.ok, emailError: sent.error }, ip);

  if (!sent.ok) {
    return NextResponse.json({ ok: false, error: 'email-send-failed', reason: sent.error, hint: 'User đã tạo nhưng OTP gửi thất bại. Dùng /resend-otp.' }, { status: 502 });
  }

  return NextResponse.json({ ok: true, userId: user.id, message: 'OTP đã gửi. Kiểm tra email và nhập mã tại /verify.' }, { status: 201 });
}
