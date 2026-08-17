import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { emailConfigured, sendEmail, buildOtpEmail } from '@/lib/email';
import { generateOtp, hashOtp, OTP_TTL_MS } from '@/lib/otp';
import { auditAnon, ipFromRequest } from '@/lib/audit';
import { rateLimitCheck, ipFromHeaders } from '@/lib/rate-limit';
import { validateInviteCode, consumeInviteAtomic, inviteErrorHttpStatus } from '@/lib/invite-guard';
import { PASSWORD_MIN_LENGTH, isPasswordAcceptable } from '@/lib/password-policy.mjs';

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
  // V9b (D122f · luật cũ Jason): người không có mã ⇒ 403. CẤM nới.
  if (!inviteCode) return NextResponse.json({ ok: false, error: 'invite-required', hint: 'Signup Lucky CRM cần invite code từ Founder.' }, { status: 403 });
  if (!EMAIL_RE.test(email)) return NextResponse.json({ ok: false, error: 'invalid-email' }, { status: 400 });
  // V9b (RULE-3): mật khẩu tối thiểu đọc từ password-policy.mjs — CẤM khai lại con số.
  if (!isPasswordAcceptable(password)) return NextResponse.json({ ok: false, error: 'password-too-short', min: PASSWORD_MIN_LENGTH }, { status: 400 });
  if (name.length < 2 || name.length > 60) return NextResponse.json({ ok: false, error: 'invalid-name' }, { status: 400 });

  // V9b (RULE-3): luật kiểm mã DÙNG CHUNG với /accept qua invite-guard.ts.
  const check = await validateInviteCode(inviteCode);
  if (!check.ok) {
    // Giữ nguyên shape lỗi cũ để không đổi contract (test/UI đang bám).
    const legacyMap: Record<string, { error: string; status: number }> = {
      'not-found': { error: 'invite-invalid', status: 403 },
      'revoked': { error: 'invite-revoked', status: 410 },
      'expired': { error: 'invite-expired', status: 410 },
      'exhausted': { error: 'invite-exhausted', status: 410 },
    };
    const l = legacyMap[check.error] || { error: `invite-${check.error}`, status: inviteErrorHttpStatus(check.error) };
    return NextResponse.json({ ok: false, error: l.error }, { status: l.status });
  }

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

  // V9c (D122f) — tiêu mã NGUYÊN TỬ + tạo user trong một transaction.
  // Trước đây signup kiểm nhưng KHÔNG tăng ⇒ một mã maxUses=1 đẻ được N tài khoản (⑮).
  // Rollback: tạo user fail (email trùng race, DB down) ⇒ usedCount tự khôi phục.
  const txResult = await prisma.$transaction(async (tx) => {
    const consume = await consumeInviteAtomic(inviteCode, tx);
    if (!consume.ok) throw new Error(`invite-${consume.error}`);
    const user = await tx.user.create({
      data: {
        email,
        passwordHash,
        name,
        role: 'STAFF',
        emailVerified: false,
        status: 'ACTIVE',
        emailOtps: { create: { otpHash, purpose: 'signup', expiresAt } },
      },
      select: { id: true },
    });
    return { user };
  }).catch((err: Error) => ({ error: err.message }));

  if ('error' in txResult) {
    if (txResult.error.startsWith('invite-')) {
      return NextResponse.json({ ok: false, error: txResult.error }, { status: 410 });
    }
    return NextResponse.json({ ok: false, error: 'signup-failed', reason: txResult.error }, { status: 500 });
  }
  const user = txResult.user;

  const mail = buildOtpEmail({ otp, purpose: 'signup', ttlMinutes: 10 });
  const sent = await sendEmail({ to: email, subject: mail.subject, html: mail.html, text: mail.text });
  await auditAnon('AUTH.SIGNUP', { email, userId: user.id, emailSent: sent.ok, emailError: sent.error, inviteCode }, ip);

  if (!sent.ok) {
    return NextResponse.json({ ok: false, error: 'email-send-failed', reason: sent.error, hint: 'User đã tạo nhưng OTP gửi thất bại. Dùng /resend-otp.' }, { status: 502 });
  }

  return NextResponse.json({ ok: true, userId: user.id, message: 'OTP đã gửi. Kiểm tra email và nhập mã tại /verify.' }, { status: 201 });
}
