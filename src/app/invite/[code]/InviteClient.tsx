'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { PASSWORD_MIN_LENGTH } from '@/lib/password-policy.mjs';

type InviteData = {
  workspaceName: string | null;
  invitedRole: string;
  inviterName: string;
  // D124c · CẮT inviterEmail: bề mặt vô danh không lộ email người mời (chạm D46).
  expiresAt: string;
  // D124c · CẮT remainingUses: "còn N lượt" là chi tiết cơ chế, khách không cần biết.
  email: string | null;
};

export default function InviteClient({
  code,
  status,
  invite,
  isLoggedIn,
  currentEmail,
}: {
  code: string;
  status: 'valid' | 'not-found' | 'revoked' | 'expired' | 'exhausted';
  invite: InviteData | null;
  isLoggedIn: boolean;
  currentEmail: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  const errorMap: Record<string, string> = {
    'unauthorized': 'Chưa đăng nhập.',
    'invite-not-found': 'Invite không tồn tại.',
    'invite-revoked': 'Invite đã bị thu hồi.',
    'invite-expired': 'Invite đã hết hạn.',
    'invite-exhausted': 'Invite đã hết lượt dùng.',
    'inactive': 'Tài khoản đang bị khoá.',
    'email-not-verified': 'Xác thực email trước.',
    'email-mismatch': 'Lời mời gắn với email khác — đăng nhập bằng đúng email đó.',
    'password-too-short': `Mật khẩu phải ≥ ${PASSWORD_MIN_LENGTH} ký tự.`,
    'invalid-name': 'Tên phải 2-60 ký tự.',
    'invite-code-only': 'Lời mời này là mã chuyển tay — dùng /signup.',
    'email-exists': 'Email đã có tài khoản — đăng nhập rồi mở link mời.',
  };

  async function acceptLoggedIn() {
    setErr(null); setBusy(true);
    const res = await fetch(`/api/invites/${code}/accept`, { method: 'POST' });
    setBusy(false);
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(errorMap[j?.error] || j?.error || 'Không nhận được lời mời.');
      return;
    }
    // K13 · V4 — chế độ 2 (needsNewWorkspace): đi qua /workspaces để tự tạo (dùng LẠI đường có sẵn).
    if (j?.needsNewWorkspace) {
      router.push('/workspaces?intent=create-own');
    } else {
      router.push('/dashboard');
    }
    router.refresh();
  }

  async function acceptWithPassword() {
    setErr(null); setBusy(true);
    const res = await fetch(`/api/invites/${code}/accept-with-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password, name }),
    });
    setBusy(false);
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(errorMap[j?.error] || j?.error || 'Không đặt mật khẩu được.');
      return;
    }
    if (j?.needsNewWorkspace) {
      router.push('/workspaces?intent=create-own');
    } else {
      router.push('/dashboard');
    }
    router.refresh();
  }

  if (status !== 'valid' || !invite) {
    const msgMap: Record<string, string> = {
      'not-found': 'Invite không tồn tại.',
      'revoked': 'Invite đã bị thu hồi bởi workspace owner.',
      'expired': 'Invite đã hết hạn.',
      'exhausted': 'Invite đã đạt số lượt dùng tối đa.',
    };
    const msg = msgMap[status] || 'Invite không hợp lệ.';
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--surface)' }}>
        <div className="card p-8" style={{ width: 420 }}>
          <div className="text-xs muted uppercase tracking-wide">Lucky CRM</div>
          <div className="font-strong text-lg mt-1 mb-2">Không thể nhận lời mời</div>
          <div className="text-sm mb-4">{msg}</div>
          <div className="text-xs muted mb-4">Liên hệ người mời để nhận mã mời mới.</div>
          <Link href="/login" className="lp-btn lp-btn-primary w-full inline-block text-center">Về trang đăng nhập</Link>
        </div>
      </div>
    );
  }

  const targetLabel = invite.workspaceName
    ? <>vào workspace <strong>{invite.workspaceName}</strong></>
    : <>làm <strong>{invite.invitedRole}</strong> — bạn sẽ tự tạo workspace riêng sau khi nhận</>;

  // Ba luồng — K13 · V9 · D122c:
  //   A. isLoggedIn                         → luồng cũ /accept (giữ nguyên).
  //   B. !isLoggedIn && invite.email        → form đặt mật khẩu (V9 mới, email khoá cứng).
  //   C. !isLoggedIn && !invite.email       → mã chuyển tay: trỏ sang /signup (V9b · CẤM cửa thứ hai).

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--surface)' }}>
      <div className="card p-8" style={{ width: 480 }}>
        <div className="text-xs muted uppercase tracking-wide">Lucky CRM · Lời mời</div>
        <div className="font-strong text-xl mt-1 mb-4">
          Bạn được mời {targetLabel}
        </div>
        <div className="text-sm mb-5">
          <div><strong>{invite.inviterName}</strong> mời bạn với vai <span className="font-mono text-xs" style={{ background: 'var(--surface)', padding: 'var(--sp-1) var(--sp-2b)', borderRadius: 4 }}>{invite.invitedRole}</span>.</div>
        </div>

        {isLoggedIn && (
          <>
            <div className="text-xs muted mb-3">Đang đăng nhập với <strong>{currentEmail}</strong>.</div>
            {err && <div className="text-xs mb-3" style={{ color: 'var(--data-neg)' }}>{err}</div>}
            <button className="lp-btn lp-btn-primary w-full mb-2" onClick={acceptLoggedIn} disabled={busy}>
              {busy ? 'Đang nhận…' : 'Nhận lời mời'}
            </button>
            <div className="text-xs muted text-center">
              Không phải bạn? <Link href="/api/auth/logout" className="hover:underline">Đăng xuất</Link> rồi mở lại link.
            </div>
          </>
        )}

        {!isLoggedIn && invite.email && (
          <>
            <div className="text-xs mb-3">
              Đặt mật khẩu để nhận lời mời. Tài khoản sẽ dùng email <strong>{invite.email}</strong> (không đổi được).
            </div>
            <div className="mb-2">
              <label className="text-xs muted block mb-1">Tên hiển thị</label>
              <input className="lp-input w-full" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Châu Trần" maxLength={60} />
            </div>
            <div className="mb-3">
              <label className="text-xs muted block mb-1">Mật khẩu (≥ {PASSWORD_MIN_LENGTH} ký tự)</label>
              <input className="lp-input w-full" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={PASSWORD_MIN_LENGTH} />
            </div>
            {err && <div className="text-xs mb-3" style={{ color: 'var(--data-neg)' }}>{err}</div>}
            <button className="lp-btn lp-btn-primary w-full mb-2" onClick={acceptWithPassword} disabled={busy || password.length < PASSWORD_MIN_LENGTH || name.length < 2}>
              {busy ? 'Đang tạo tài khoản…' : 'Đặt mật khẩu & nhận lời mời'}
            </button>
            <div className="text-xs muted text-center">
              Email đã có tài khoản? <Link href={`/login?next=${encodeURIComponent('/invite/' + code)}`} className="hover:underline">Đăng nhập</Link> rồi mở lại link.
            </div>
          </>
        )}

        {!isLoggedIn && !invite.email && (
          <>
            <div className="text-xs muted mb-3">Lời mời này là mã chuyển tay — đăng ký bằng /signup rồi mở lại link.</div>
            <Link
              href={`/signup?invite=${encodeURIComponent(code)}`}
              className="lp-btn lp-btn-primary w-full inline-block text-center mb-2"
            >
              Đăng ký (yêu cầu OTP)
            </Link>
            <Link
              href={`/login?next=${encodeURIComponent('/invite/' + code)}`}
              className="lp-btn w-full inline-block text-center"
            >
              Đã có tài khoản? Đăng nhập
            </Link>
          </>
        )}

        <div className="mt-6 pt-4 text-xs muted" style={{ borderTop: '1px solid var(--border-decorative)' }}>
          Hết hạn: {new Date(invite.expiresAt).toLocaleString('vi-VN')}.
        </div>
      </div>
    </div>
  );
}
