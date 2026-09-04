'use client';
import { useEffect, useState } from 'react';

type Props = { elevated: boolean; elevExp: number | null };

export default function IdentityRevealClient({ elevated, elevExp }: Props) {
  const [enrolled, setEnrolled] = useState<boolean | null>(null);
  const [secret, setSecret] = useState('');
  const [otpauth, setOtpauth] = useState('');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/settings/identity-reveal')
      .then((r) => r.json())
      .then((d) => {
        if (!d.ok) { setMsg('unavailable'); return; }
        setEnrolled(d.enrolled);
        if (!d.enrolled) { setSecret(d.secret); setOtpauth(d.otpauth); }
      })
      .catch(() => setMsg('load error'));
  }, []);

  async function submit() {
    if (!code.trim()) return;
    setBusy(true); setMsg('');
    const res = await fetch('/api/settings/identity-reveal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code.trim(), ...(enrolled ? {} : { secret }) }),
    }).then((r) => r.json()).catch(() => ({ ok: false, error: 'network' }));
    setBusy(false);
    if (res.ok) { setMsg('Unlocked'); setTimeout(() => location.reload(), 800); }
    else { setMsg('Fail: ' + (res.error || 'failed')); }
  }

  async function lock() {
    setBusy(true); setMsg('');
    const res = await fetch('/api/settings/identity-reveal', { method: 'DELETE' })
      .then((r) => r.json()).catch(() => ({ ok: false, error: 'network' }));
    setBusy(false);
    if (res.ok) { setMsg('Locked'); setTimeout(() => location.reload(), 500); }
    else { setMsg('Fail: ' + (res.error || 'failed')); }
  }

  const remaining = elevExp ? Math.max(0, Math.round((elevExp - Date.now()) / 60000)) : null;

  return (
    <div style={{ maxWidth: 460 }}>
      <h1 className="text-2xl font-strong mb-1">System diagnostics</h1>
      <p className="muted text-sm mb-6">Step-up verification.</p>

      {elevated && (
        <div className="card p-4 mb-4" style={{ borderColor: 'var(--ink)' }}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold inline-flex items-center gap-1.5"><span style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--data-pos)', display: 'inline-block' }} /> Active session</div>
              {remaining != null && <div className="text-xs muted mt-1">~{remaining} min remaining</div>}
            </div>
            <button
              className="lp-btn"
              onClick={lock}
              disabled={busy}
              style={{ height: 30, padding: '0 14px' }}
              title="End the active session now"
            >
              {busy ? '…' : 'Lock'}
            </button>
          </div>
        </div>
      )}

      {enrolled === null && <div className="muted text-sm">Loading…</div>}

      {enrolled === false && (
        <div className="card p-4 mb-4">
          <div className="text-sm font-semibold mb-2">First-time setup</div>
          <p className="text-xs muted mb-2">Add this secret to your authenticator app (separate from login 2FA), then enter the current code to confirm.</p>
          <div className="font-mono text-xs break-all mb-2 p-2" style={{ background: 'var(--surface-raised)', borderRadius: 'var(--radius-field)' }}>{secret}</div>
          <div className="font-mono text-[10px] break-all muted mb-1">{otpauth}</div>
        </div>
      )}

      {enrolled !== null && (
        <div className="card p-4">
          <label className="text-xs muted block mb-1">6-digit code</label>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            placeholder="000000"
            className="font-mono w-full mb-3 px-3 py-2"
            style={{ border: '1px solid var(--border-decorative)', borderRadius: 'var(--radius-field)', letterSpacing: 'var(--ls-wide)' }}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
          <button className="lp-btn" onClick={submit} disabled={busy || code.length !== 6} style={{ height: 34, padding: '0 16px' }}>
            {busy ? '…' : 'Verify'}
          </button>
          {msg && <span className="text-sm ml-3">{msg}</span>}
        </div>
      )}
    </div>
  );
}
