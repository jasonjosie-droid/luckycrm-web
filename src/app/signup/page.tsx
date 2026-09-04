'use client';

import { Suspense, useState } from 'react';
import { Icon } from '@/components/shell/icons';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';

function SignupInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const invite = sp.get('invite') || '';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!invite) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--surface)' }}>
        <div className="card p-8" style={{ width: 420 }}>
          <div className="text-xs muted uppercase tracking-wide">Lucky CRM</div>
          <div className="font-strong text-lg mt-1 mb-3" style={{ display: "inline-flex", alignItems: "center", gap: 'var(--sp-2b)' }}><Icon name="lock" size={18} /> Cần invite code</div>
          <div className="text-sm mb-4">
            Đăng ký Lucky CRM chỉ khả dụng qua invite link. Liên hệ FOUNDER của team để nhận link mời.
          </div>
          <div className="text-xs muted mb-6">
            Nếu bạn nhận được invite qua email/Telegram → mở link đó (dạng <code className="font-mono">/invite/XXXX</code>) thay vì URL này.
          </div>
          <Link href="/login" className="lp-btn lp-btn-primary w-full inline-block text-center">Về trang đăng nhập</Link>
        </div>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setBusy(true);
    const res = await fetch('/api/auth/signup', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name, inviteCode: invite }),
    });
    setBusy(false);
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      const map: Record<string, string> = {
        'missing-fields': 'Điền đầy đủ email, tên, mật khẩu.',
        'invite-required': 'Cần invite code từ Founder để đăng ký.',
        'invite-invalid': 'Invite code không tồn tại.',
        'invite-revoked': 'Invite đã bị thu hồi. Xin invite mới.',
        'invite-expired': 'Invite đã hết hạn. Xin invite mới.',
        'invite-exhausted': 'Invite đã hết lượt dùng. Xin invite mới.',
        'invalid-email': 'Email không hợp lệ.',
        'password-too-short': 'Mật khẩu tối thiểu 8 ký tự.',
        'invalid-name': 'Tên từ 2-60 ký tự.',
        'email-taken': 'Email đã đăng ký. Vào trang đăng nhập.',
        'email-unverified': 'Email đã đăng ký nhưng chưa xác thực. Chuyển sang trang nhập OTP.',
        'email-not-configured': 'Server email chưa cấu hình. Liên hệ admin.',
        'email-send-failed': 'Gửi OTP thất bại. Thử lại sau vài phút hoặc dùng /verify để yêu cầu mã mới.',
        'rate-limited': 'Quá nhiều lần thử. Chờ vài phút.',
      };
      setErr(map[j?.error] || j?.error || 'Có lỗi xảy ra.');
      if (j?.error === 'email-unverified') {
        const q = invite ? `&invite=${encodeURIComponent(invite)}` : '';
        setTimeout(() => router.push(`/verify?email=${encodeURIComponent(email)}${q}`), 1500);
      }
      return;
    }
    const q = invite ? `&invite=${encodeURIComponent(invite)}` : '';
    router.push(`/verify?email=${encodeURIComponent(email)}${q}`);
  }

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--surface)' }}>
      <div className="card p-8" style={{ width: 380 }}>
        <div className="mb-6">
          <div className="font-strong text-lg">Đăng ký Lucky CRM</div>
          <div className="muted text-xs">Quản lý Google Ads đa workspace</div>
          {invite && (
            <div className="text-xs mt-3 p-2" style={{ background: 'var(--surface)', borderRadius: 6 }}>
              <Icon name="confirmation_number" size={13} className="inline-block align-[-2px] mr-1" /> Bạn đang dùng invite <code className="font-mono">{invite.slice(0, 8)}…</code>. Workspace sẽ tự add sau khi xác thực email.
            </div>
          )}
        </div>
        <form onSubmit={submit}>
          <label className="text-xs muted">Họ tên</label>
          <input className="lp-input mb-3" type="text" value={name} onChange={(e) => setName(e.target.value)} required autoFocus maxLength={60} />
          <label className="text-xs muted">Email</label>
          <input className="lp-input mb-3" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
          <label className="text-xs muted">Mật khẩu (tối thiểu 8 ký tự)</label>
          <input className="lp-input mb-4" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
          {err && <div className="text-xs mb-3" style={{ color: 'var(--data-neg)' }}>{err}</div>}
          <button className="lp-btn lp-btn-primary w-full mb-3" type="submit" disabled={busy}>{busy ? 'Đang gửi OTP…' : 'Tạo tài khoản'}</button>
          <div className="text-xs muted text-center">
            Đã có tài khoản? <Link href={invite ? `/login?invite=${encodeURIComponent(invite)}&next=${encodeURIComponent('/invite/' + invite)}` : '/login'} className="hover:underline">Đăng nhập</Link>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center muted">Loading…</div>}>
      <SignupInner />
    </Suspense>
  );
}
