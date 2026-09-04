'use client';

import { Suspense, useEffect, useState } from 'react';
import { Icon } from '@/components/shell/icons';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';

function VerifyInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const emailFromUrl = sp.get('email') || '';
  const inviteCode = sp.get('invite') || '';
  const [email, setEmail] = useState(emailFromUrl);
  const [otp, setOtp] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => setResendCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setInfo(null); setBusy(true);
    const res = await fetch('/api/auth/verify-otp', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp }),
    });
    setBusy(false);
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      const map: Record<string, string> = {
        'missing-fields': 'Điền email + mã 6 số.',
        'invalid-otp-format': 'Mã phải gồm 6 chữ số.',
        'otp-expired-or-missing': 'Mã hết hạn hoặc không tồn tại. Bấm "Gửi lại mã".',
        'invalid-otp': 'Mã không đúng.',
        'invalid': 'Email không tìm thấy.',
        'inactive': 'Tài khoản đang bị khoá.',
        'rate-limited': 'Quá nhiều lần thử. Chờ vài phút.',
      };
      setErr(map[j?.error] || j?.error || 'Xác thực thất bại.');
      return;
    }
    // If invite code present, auto-accept before redirecting.
    if (inviteCode) {
      const acceptRes = await fetch(`/api/invites/${inviteCode}/accept`, { method: 'POST' });
      if (acceptRes.ok) {
        router.push('/dashboard');
        router.refresh();
        return;
      }
      // Invite accept failed → limbo (contact founder)
      setInfo('Xác thực xong nhưng invite đã hết hạn/bị thu hồi. Đang chuyển sang trang chờ Founder…');
      router.push('/limbo');
      router.refresh();
      return;
    }
    router.push(j?.redirect || '/limbo');
    router.refresh();
  }

  async function resend() {
    if (resendCooldown > 0) return;
    setErr(null); setInfo(null);
    const res = await fetch('/api/auth/resend-otp', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const j = await res.json().catch(() => ({}));
    if (res.ok) {
      if (j?.alreadyVerified) {
        setInfo('Email này đã xác thực rồi. Đang chuyển sang trang đăng nhập…');
        setTimeout(() => router.push('/login'), 1500);
        return;
      }
      setInfo('Đã gửi mã mới. Kiểm tra email (cả Spam/Promotions).');
      setResendCooldown(60);
    } else if (j?.error === 'cooldown') {
      setResendCooldown(j?.waitSec || 60);
      setErr(`Chờ ${j?.waitSec || 60}s trước khi gửi lại.`);
    } else {
      setErr('Không gửi được mã. Thử lại sau.');
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--surface)' }}>
      <div className="card p-8" style={{ width: 380 }}>
        <div className="mb-6">
          <div className="font-strong text-lg">Xác thực email</div>
          <div className="muted text-xs">Nhập mã 6 chữ số đã gửi qua email.</div>
          {inviteCode && (
            <div className="text-xs mt-3 p-2" style={{ background: 'var(--surface)', borderRadius: 6 }}>
              <Icon name="confirmation_number" size={13} className="inline-block align-[-2px] mr-1" /> Sau khi xác thực, sẽ tự add vào workspace theo invite.
            </div>
          )}
        </div>
        <form onSubmit={submit}>
          <label className="text-xs muted">Email</label>
          <input className="lp-input mb-3" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required readOnly={!!emailFromUrl} />
          <label className="text-xs muted">Mã OTP</label>
          <input
            className="lp-input mb-4 font-mono"
            style={{ fontSize: 'var(--type-xl)', letterSpacing: 8, textAlign: 'center' }}
            placeholder="000000"
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            autoFocus
            required
          />
          {err && <div className="text-xs mb-3" style={{ color: 'var(--data-neg)' }}>{err}</div>}
          {info && <div className="text-xs mb-3" style={{ color: 'var(--data-pos)' }}>{info}</div>}
          <button className="lp-btn lp-btn-primary w-full mb-2" type="submit" disabled={busy || otp.length !== 6}>{busy ? 'Đang xác thực…' : 'Xác thực'}</button>
          <button type="button" className="text-xs muted hover:underline w-full text-center" onClick={resend} disabled={resendCooldown > 0}>
            {resendCooldown > 0 ? `Gửi lại mã sau ${resendCooldown}s` : 'Không nhận được mã? Gửi lại'}
          </button>
          <div className="text-xs muted text-center mt-4">
            <Link href="/signup" className="hover:underline">← Đổi email đăng ký</Link>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center muted">Loading…</div>}>
      <VerifyInner />
    </Suspense>
  );
}
