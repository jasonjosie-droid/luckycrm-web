'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

type InviteData = {
  workspaceName: string;
  invitedRole: string;
  inviterName: string;
  inviterEmail: string;
  expiresAt: string;
  remainingUses: number;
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

  async function accept() {
    setErr(null); setBusy(true);
    const res = await fetch(`/api/invites/${code}/accept`, { method: 'POST' });
    setBusy(false);
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      const map: Record<string, string> = {
        'unauthorized': 'Chưa đăng nhập.',
        'invite-not-found': 'Invite không tồn tại.',
        'invite-revoked': 'Invite đã bị thu hồi.',
        'invite-expired': 'Invite đã hết hạn.',
        'invite-exhausted': 'Invite đã hết lượt dùng.',
        'inactive': 'Tài khoản đang bị khoá.',
        'email-not-verified': 'Xác thực email trước.',
      };
      setErr(map[j?.error] || j?.error || 'Không accept được.');
      return;
    }
    router.push('/dashboard');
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
          <div className="font-bold text-lg mt-1 mb-2">Không thể tham gia workspace</div>
          <div className="text-sm mb-4">{msg}</div>
          <div className="text-xs muted mb-4">Liên hệ người mời để nhận invite mới.</div>
          <Link href="/login" className="lp-btn lp-btn-primary w-full inline-block text-center">Về trang đăng nhập</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--surface)' }}>
      <div className="card p-8" style={{ width: 460 }}>
        <div className="text-xs muted uppercase tracking-wide">Lucky CRM · Lời mời workspace</div>
        <div className="font-bold text-xl mt-1 mb-4">
          Tham gia <span style={{ color: '#111' }}>{invite.workspaceName}</span>
        </div>
        <div className="text-sm mb-5">
          <div><strong>{invite.inviterName}</strong> ({invite.inviterEmail}) đã mời bạn tham gia workspace với role <span className="font-mono text-xs" style={{ background: 'var(--surface)', padding: '2px 6px', borderRadius: 4 }}>{invite.invitedRole}</span>.</div>
        </div>

        {isLoggedIn ? (
          <>
            <div className="text-xs muted mb-3">Đang đăng nhập với <strong>{currentEmail}</strong>.</div>
            {err && <div className="text-xs mb-3" style={{ color: '#dc2626' }}>{err}</div>}
            <button className="lp-btn lp-btn-primary w-full mb-2" onClick={accept} disabled={busy}>
              {busy ? 'Đang tham gia…' : 'Tham gia workspace'}
            </button>
            <div className="text-xs muted text-center">
              Không phải bạn? <Link href="/api/auth/logout" className="hover:underline">Đăng xuất</Link> rồi mở lại link.
            </div>
          </>
        ) : (
          <>
            <div className="text-xs muted mb-3">Đăng ký hoặc đăng nhập để chấp nhận invite.</div>
            <Link
              href={`/signup?invite=${encodeURIComponent(code)}`}
              className="lp-btn lp-btn-primary w-full inline-block text-center mb-2"
            >
              Tạo tài khoản mới
            </Link>
            <Link
              href={`/login?invite=${encodeURIComponent(code)}&next=${encodeURIComponent('/invite/' + code)}`}
              className="lp-btn w-full inline-block text-center"
            >
              Đã có tài khoản? Đăng nhập
            </Link>
          </>
        )}

        <div className="mt-6 pt-4 text-xs muted" style={{ borderTop: '1px solid var(--border)' }}>
          Còn <strong>{invite.remainingUses}</strong> lượt dùng. Hết hạn: {new Date(invite.expiresAt).toLocaleString('vi-VN')}.
        </div>
      </div>
    </div>
  );
}
