'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { relTime } from '@/lib/format';
import { Icon } from '@/components/shell/icons';

type Attempt = { id: number; ip: string | null; userAgent: string | null; success: boolean; reason: string | null; createdAt: string };

export default function SecurityClient(props: { totpEnabled: boolean; totpEnabledAt: string | null; backupRemaining: number; loginHistory: Attempt[] }) {
  const router = useRouter();
  const [step, setStep] = useState<'idle' | 'setup' | 'backup' | 'disable' | 'regen'>('idle');
  const [secret, setSecret] = useState('');
  const [otpauth, setOtpauth] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function startSetup() {
    setBusy(true);
    const res = await fetch('/api/2fa/setup', { method: 'POST' });
    setBusy(false);
    const j = await res.json();
    if (res.ok) { setSecret(j.secret); setOtpauth(j.otpauthUrl); setStep('setup'); setMsg(null); }
    else setMsg({ text: j.error, ok: false });
  }

  async function confirmEnable() {
    if (!/^\d{6}$/.test(code)) { setMsg({ text: 'Code phải 6 chữ số', ok: false }); return; }
    setBusy(true);
    const res = await fetch('/api/2fa/enable', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    setBusy(false);
    const j = await res.json();
    if (res.ok) { setBackupCodes(j.backupCodes); setStep('backup'); setCode(''); setMsg(null); router.refresh(); }
    else setMsg({ text: j.error || 'Fail', ok: false });
  }

  async function confirmDisable() {
    if (!password) { setMsg({ text: 'Cần nhập password để disable', ok: false }); return; }
    setBusy(true);
    const res = await fetch('/api/2fa/disable', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    setBusy(false);
    const j = await res.json();
    if (res.ok) { setStep('idle'); setPassword(''); setMsg({ text: 'Đã tắt 2FA', ok: true }); router.refresh(); }
    else setMsg({ text: j.error || 'Fail', ok: false });
  }

  async function confirmRegen() {
    setBusy(true);
    const res = await fetch('/api/2fa/regenerate-backup', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    setBusy(false);
    const j = await res.json();
    if (res.ok) { setBackupCodes(j.backupCodes); setStep('backup'); setPassword(''); router.refresh(); }
    else setMsg({ text: j.error || 'Fail', ok: false });
  }

  const qrSrc = otpauth ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(otpauth)}` : '';

  return (
    <>
      <div className="card p-5 mb-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold mb-1">Two-factor authentication (TOTP)</h2>
            {props.totpEnabled ? (
              <div className="text-sm">
                <span className="font-semibold inline-flex items-center gap-1" style={{ color: 'var(--data-pos)' }}><Icon name="check" size={13} /> Đã bật</span>
                <span className="muted"> · từ {props.totpEnabledAt ? new Date(props.totpEnabledAt).toLocaleString('vi-VN') : '?'}</span>
                <div className="text-xs muted mt-1">Backup codes còn lại: <span className="font-mono font-semibold">{props.backupRemaining}/10</span></div>
              </div>
            ) : (
              <div className="text-sm muted">Chưa bật. Bật 2FA để tăng bảo mật (khuyến nghị cho FOUNDER).</div>
            )}
          </div>
          <div className="flex gap-2">
            {!props.totpEnabled && step === 'idle' && <button className="lp-btn lp-btn-primary" onClick={startSetup} disabled={busy}>Bật 2FA</button>}
            {props.totpEnabled && (
              <>
                <button className="lp-btn" onClick={() => { setStep(step === 'regen' ? 'idle' : 'regen'); setMsg(null); }}>Regen backup codes</button>
                <button className="lp-btn" style={{ color: 'var(--data-neg)' }} onClick={() => { setStep(step === 'disable' ? 'idle' : 'disable'); setMsg(null); }}>Tắt 2FA</button>
              </>
            )}
          </div>
        </div>

        {step === 'setup' && (
          <div className="mt-5 pt-5" style={{ borderTop: '1px solid var(--border)' }}>
            <div className="text-sm mb-3">1. Mở app authenticator (Google Authenticator / Authy / 1Password / Bitwarden) → quét QR hoặc paste secret:</div>
            <div className="flex gap-5 items-start">
              {qrSrc && <img src={qrSrc} alt="QR" width={220} height={220} style={{ border: '1px solid var(--border)', borderRadius: 4, background: 'var(--surface-panel)' }} />}
              <div className="flex-1">
                <div className="text-xs muted mb-1">Secret (paste manual nếu không quét được):</div>
                <input readOnly value={secret} className="lp-input font-mono" style={{ fontSize: 13 }} onFocus={(e) => e.currentTarget.select()} />
                <div className="text-xs muted mt-1">otpauth URL:</div>
                <input readOnly value={otpauth} className="lp-input font-mono" style={{ fontSize: 11 }} onFocus={(e) => e.currentTarget.select()} />
              </div>
            </div>
            <div className="text-sm mt-4 mb-2">2. Nhập code 6 số hiển thị trong app để xác nhận:</div>
            <div className="flex gap-2 items-center">
              <input className="lp-input font-mono" style={{ width: 140, fontSize: 18, letterSpacing: 4, textAlign: 'center' }} placeholder="000000" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
              <button className="lp-btn lp-btn-primary" onClick={confirmEnable} disabled={busy || code.length !== 6}>Xác nhận & bật</button>
              <button className="lp-btn" onClick={() => { setStep('idle'); setCode(''); setMsg(null); }}>Huỷ</button>
            </div>
          </div>
        )}

        {step === 'backup' && backupCodes.length > 0 && (
          <div className="mt-5 pt-5" style={{ borderTop: '1px solid var(--border)' }}>
            <div className="font-semibold text-sm mb-1 inline-flex items-center gap-1" style={{ color: 'var(--data-pos)' }}><Icon name="check" size={13} /> Backup codes — copy ngay, mỗi code chỉ dùng 1 lần</div>
            <div className="text-xs muted mb-3">Dùng khi mất điện thoại. Khi hết → phải Regen (sẽ vô hiệu bộ cũ).</div>
            <div className="grid grid-cols-2 gap-2 mb-3">
              {backupCodes.map((c, i) => (
                <code key={i} className="card-soft p-2 text-center font-mono text-sm">{c}</code>
              ))}
            </div>
            <div className="flex gap-2">
              <button className="lp-btn" onClick={() => navigator.clipboard.writeText(backupCodes.join('\n')).then(() => setMsg({ text: 'Copied 10 codes', ok: true }))}>Copy tất cả</button>
              <button className="lp-btn lp-btn-primary" onClick={() => { setStep('idle'); setBackupCodes([]); }}>Đã lưu</button>
            </div>
          </div>
        )}

        {step === 'disable' && (
          <div className="mt-5 pt-5" style={{ borderTop: '1px solid var(--border)' }}>
            <div className="text-sm mb-2 inline-flex items-center gap-1" style={{ color: 'var(--data-neg)' }}><Icon name="warning" size={13} /> Tắt 2FA sẽ giảm bảo mật. Nhập password để xác nhận:</div>
            <div className="flex gap-2">
              <input className="lp-input" type="password" placeholder="Password hiện tại" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button className="lp-btn" style={{ color: 'var(--data-neg)' }} onClick={confirmDisable} disabled={busy}>Tắt 2FA</button>
              <button className="lp-btn" onClick={() => { setStep('idle'); setPassword(''); }}>Huỷ</button>
            </div>
          </div>
        )}

        {step === 'regen' && (
          <div className="mt-5 pt-5" style={{ borderTop: '1px solid var(--border)' }}>
            <div className="text-sm mb-2 muted">Regenerate 10 backup codes mới — codes cũ sẽ bị vô hiệu ngay. Nhập password:</div>
            <div className="flex gap-2">
              <input className="lp-input" type="password" placeholder="Password hiện tại" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button className="lp-btn lp-btn-primary" onClick={confirmRegen} disabled={busy}>Regenerate</button>
              <button className="lp-btn" onClick={() => { setStep('idle'); setPassword(''); }}>Huỷ</button>
            </div>
          </div>
        )}

        {msg && <div className="text-xs mt-3" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</div>}
      </div>

      <div className="card overflow-hidden">
        <div className="px-4 py-3 font-semibold text-sm" style={{ borderBottom: '1px solid var(--border)' }}>Login history (20 gần nhất)</div>
        <table className="lp-table">
          <thead><tr><th>When</th><th>Status</th><th>Reason</th><th>IP</th><th>User agent</th></tr></thead>
          <tbody>
            {props.loginHistory.map((h) => (
              <tr key={h.id}>
                <td className="text-xs muted">{relTime(h.createdAt)}</td>
                <td><span className="text-xs font-bold" style={{ color: h.success ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{h.success ? 'OK' : 'FAIL'}</span></td>
                <td className="text-xs font-mono">{h.reason}</td>
                <td className="text-xs">{h.ip || '—'}</td>
                <td className="text-xs muted" style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.userAgent || '—'}</td>
              </tr>
            ))}
            {props.loginHistory.length === 0 && <tr><td colSpan={5} className="text-center muted py-6">Chưa có bản ghi.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card-soft p-4 mt-5 text-xs muted">
        <strong className="ink">Cơ chế bảo vệ:</strong> Sau 5 lần fail login trong 15 phút (theo email) hoặc 15 lần (theo IP) → tài khoản bị lock trong 15 phút.
        Khi bật 2FA, đăng nhập cần thêm code 6 số từ authenticator app (chuẩn RFC 6238 TOTP, window ±1 step). Secret encrypt AES-256-GCM key derived từ AUTH_SECRET.
      </div>
    </>
  );
}
