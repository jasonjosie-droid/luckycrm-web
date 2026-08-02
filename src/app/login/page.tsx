'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<'password' | '2fa'>('password');
  const [code, setCode] = useState('');
  const [useBackup, setUseBackup] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setBusy(true);
    const res = await fetch('/api/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    setBusy(false);
    const j = await res.json();
    if (!res.ok) {
      if (j.error === 'account-locked') setErr(`Tài khoản đã bị khoá tạm thời sau nhiều lần login sai. Thử lại sau ${j.retryAfterMin} phút.`);
      else setErr('Email hoặc password không đúng.');
      return;
    }
    if (j.twoFactorRequired) { setStep('2fa'); return; }
    router.push('/dashboard'); router.refresh();
  }

  async function submit2fa(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setBusy(true);
    const body = useBackup ? { backupCode: code } : { code };
    const res = await fetch('/api/auth/verify-2fa', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    setBusy(false);
    const j = await res.json();
    if (!res.ok) {
      setErr(useBackup ? 'Backup code không hợp lệ hoặc đã dùng.' : 'Code 2FA không đúng.');
      return;
    }
    if (j.usedBackup) alert('Bạn vừa dùng 1 backup code. Còn lại vẫn valid, hãy regenerate nếu sắp hết.');
    router.push('/dashboard'); router.refresh();
  }

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--surface)' }}>
      <div className="card p-8" style={{ width: 380 }}>
        <div className="mb-6">
          <div className="font-bold text-lg">Lucky CRM</div>
          <div className="muted text-xs">Google Ads management</div>
        </div>
        {step === 'password' && (
          <form onSubmit={submit}>
            <label className="text-xs muted">Email</label>
            <input className="lp-input mb-3" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            <label className="text-xs muted">Password</label>
            <input className="lp-input mb-4" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            {err && <div className="text-xs mb-3" style={{ color: '#dc2626' }}>{err}</div>}
            <button className="lp-btn lp-btn-primary w-full mb-3" type="submit" disabled={busy}>{busy ? '…' : 'Đăng nhập'}</button>
            <div className="text-xs muted text-center">
              Chưa có tài khoản? <Link href="/signup" className="hover:underline">Đăng ký</Link>
            </div>
          </form>
        )}
        {step === '2fa' && (
          <form onSubmit={submit2fa}>
            <div className="text-sm font-semibold mb-1">Xác thực 2 lớp</div>
            <div className="text-xs muted mb-3">
              {useBackup
                ? 'Nhập 1 backup code (định dạng XXXX-XXXX). Mỗi code chỉ dùng 1 lần.'
                : 'Mở authenticator app và nhập code 6 chữ số.'}
            </div>
            <input
              className="lp-input mb-3 font-mono"
              style={{ fontSize: useBackup ? 15 : 20, letterSpacing: useBackup ? 2 : 6, textAlign: 'center' }}
              placeholder={useBackup ? 'XXXX-XXXX' : '000000'}
              maxLength={useBackup ? 9 : 6}
              value={code}
              onChange={(e) => setCode(useBackup ? e.target.value.toUpperCase() : e.target.value.replace(/\D/g, ''))}
              autoFocus
              required
            />
            {err && <div className="text-xs mb-3" style={{ color: '#dc2626' }}>{err}</div>}
            <button className="lp-btn lp-btn-primary w-full mb-2" type="submit" disabled={busy}>{busy ? '…' : 'Xác thực'}</button>
            <button type="button" className="text-xs muted hover:underline w-full text-center" onClick={() => { setUseBackup(!useBackup); setCode(''); setErr(null); }}>
              {useBackup ? '← Dùng authenticator code' : 'Mất điện thoại? Dùng backup code →'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
