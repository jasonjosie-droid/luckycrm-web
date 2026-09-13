// K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D423 · D104
// Client for /affiliate-accounts/[id]: edit + FOUNDER+ reveal-password.
// Minimal styling — kỳ 3 K-AFFPROFILE-PAGES-V2 restyles per Jason spec.

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

type Account = {
  id: number;
  networkKey: string;
  selfHostedOfferId: number | null;
  loginEmail: string | null;
  payoutMethod: string | null;
  payoutDestination: string | null;
  approvalStatus: string | null;
  note: string | null;
  registeredAt: string | null;
  hasPassword: boolean;
  profile: { id: number; profileCode: string; fullName: string };
  selfHostedOffer: { id: number; projectCode: string | null; offerName: string; landingDomain: string } | null;
};

const EDITABLE_KEYS: Array<keyof Account> = ['loginEmail', 'payoutMethod', 'payoutDestination', 'approvalStatus', 'note'];

export function AffiliateAccountDetailClient({ initial, canReveal }: { initial: Account; canReveal: boolean }) {
  const router = useRouter();
  const [a, setA] = useState(initial);
  const [pw, setPw] = useState('');
  const [reveal, setReveal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true); setError(null);
    try {
      const body: Record<string, unknown> = {};
      for (const k of EDITABLE_KEYS) body[k] = (a as Record<string, unknown>)[k];
      if (pw.length > 0) body.password = pw;
      const res = await fetch(`/api/affiliate-accounts/${a.id}`, {
        method: 'PATCH', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) { setError(j?.error ?? `HTTP ${res.status}`); return; }
      setPw('');
      router.refresh();
    } catch (err) { setError(String((err as Error).message)); }
    finally { setBusy(false); }
  }

  async function revealPassword() {
    setBusy(true); setError(null); setReveal(null);
    try {
      const res = await fetch(`/api/affiliate-accounts/${a.id}/reveal-password`, {
        method: 'POST', credentials: 'include',
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) {
        setError(j?.error === 'forbidden' ? 'Chỉ Founder trở lên được xem mật khẩu' : (j?.error ?? `HTTP ${res.status}`));
        return;
      }
      setReveal(j.password);
    } catch (err) { setError(String((err as Error).message)); }
    finally { setBusy(false); }
  }

  const set = <K extends keyof Account>(k: K, v: Account[K]) => setA((s) => ({ ...s, [k]: v }));

  return (
    <div className="mx-auto max-w-3xl p-6">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">
            {a.networkKey}
            <span className="ml-2 font-mono text-sm opacity-70">
              {a.profile.profileCode}
            </span>
          </h1>
          <p className="text-sm opacity-70">
            {a.selfHostedOfferId ? 'Self-hosted (1-1 per participation · D426)' : 'Marketplace (shared)'} · Profile: {a.profile.fullName}
            {a.selfHostedOffer ? ` · offer: ${a.selfHostedOffer.projectCode ?? a.selfHostedOffer.landingDomain}` : ''}
          </p>
        </div>
        <Link href="/affiliate-accounts" className="text-sm underline">← Danh sách</Link>
      </header>

      <section className="mb-6 grid grid-cols-1 gap-3 md:grid-cols-2">
        {EDITABLE_KEYS.map((k) => (
          <label key={k} className="flex flex-col gap-1">
            <span className="text-xs opacity-70">{String(k)}</span>
            <input
              value={((a as Record<string, unknown>)[k] as string | null) ?? ''}
              onChange={(e) => set(k, (e.target.value || null) as Account[typeof k])}
              className="rounded border p-2 text-sm"
            />
          </label>
        ))}
        <label className="flex flex-col gap-1 md:col-span-2">
          <span className="text-xs opacity-70">
            Password {a.hasPassword ? '· (đã đặt · nhập mới để đổi)' : '· (đặt lần đầu)'}
          </span>
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)}
                 className="rounded border p-2 text-sm" />
        </label>
      </section>

      <div className="mb-4 flex gap-2">
        <button onClick={save} disabled={busy} className="rounded-md border px-4 py-2 text-sm font-medium underline">
          {busy ? 'Đang lưu...' : 'Lưu'}
        </button>
        {a.hasPassword && canReveal ? (
          <button onClick={revealPassword} disabled={busy} className="rounded-md border px-3 py-2 text-sm underline">
            Reveal (FOUNDER+ · audited)
          </button>
        ) : null}
      </div>

      {reveal ? (
        <div className="mb-4 rounded border p-3">
          <p className="text-xs opacity-70">Password (rời server 1 lần · audit ghi lại):</p>
          <p className="mt-1 font-mono text-sm">{reveal}</p>
        </div>
      ) : null}

      {error ? (
        <p className="rounded border p-2 text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
