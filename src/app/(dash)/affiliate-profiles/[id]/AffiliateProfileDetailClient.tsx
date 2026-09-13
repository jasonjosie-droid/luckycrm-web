// K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D411 · D410 · D412
// Client for /affiliate-profiles/[id]: display + edit + handover + archive.
// Handover POST /handover with toUserId; archive POST /archive.
// Minimal styling — kỳ 3 K-AFFPROFILE-PAGES-V2 restyles per Jason spec.

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

type Profile = {
  id: number;
  workspaceId: number;
  profileCode: string;
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  mail: string | null;
  paypalMail: string | null;
  address1: string | null;
  phone1: string | null;
  address2: string | null;
  phone2: string | null;
  facebook: string | null;
  instagram: string | null;
  youtube: string | null;
  tiktok: string | null;
  twitter: string | null;
  linkedin: string | null;
  companyName: string | null;
  companyWebsite: string | null;
  aboutMe: string | null;
  howPromote: string | null;
  whyJoin: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  ownerUserId: number;
  owner: { id: number; name: string; email: string };
  networkAccounts: Array<{
    id: number;
    networkKey: string;
    selfHostedOfferId: number | null;
    loginEmail: string | null;
    approvalStatus: string | null;
    payoutMethod: string | null;
    payoutDestination: string | null;
    registeredAt: string | null;
  }>;
  participations: Array<{
    id: number;
    code: string;
    offer: { id: number; projectCode: string | null; offerName: string; landingDomain: string };
  }>;
};

const READONLY_KEYS: Array<keyof Profile> = ['id', 'workspaceId', 'profileCode', 'status', 'createdAt', 'updatedAt', 'ownerUserId'];

export function AffiliateProfileDetailClient({ initial }: { initial: Profile }) {
  const router = useRouter();
  const [p, setP] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [handoverTarget, setHandoverTarget] = useState('');

  async function save() {
    setBusy(true); setError(null);
    try {
      const patch: Record<string, unknown> = {};
      for (const k of Object.keys(p) as Array<keyof Profile>) {
        if (READONLY_KEYS.includes(k) || k === 'owner' || k === 'networkAccounts' || k === 'participations') continue;
        patch[k] = (p as Record<string, unknown>)[k];
      }
      const res = await fetch(`/api/affiliate-profiles/${p.id}`, {
        method: 'PATCH', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) { setError(j?.error ?? `HTTP ${res.status}`); return; }
      router.refresh();
    } catch (err) { setError(String((err as Error).message)); }
    finally { setBusy(false); }
  }

  async function handover() {
    const toUserId = Number(handoverTarget);
    if (!Number.isFinite(toUserId) || toUserId <= 0) { setError('Nhập User ID hợp lệ để bàn giao'); return; }
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/affiliate-profiles/${p.id}/handover`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toUserId }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) { setError(j?.error ?? `HTTP ${res.status}`); return; }
      router.refresh();
    } catch (err) { setError(String((err as Error).message)); }
    finally { setBusy(false); }
  }

  async function archive() {
    if (!confirm('Archive profile này? (soft delete · dữ liệu vẫn giữ)')) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/affiliate-profiles/${p.id}/archive`, {
        method: 'POST', credentials: 'include',
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) { setError(j?.error ?? `HTTP ${res.status}`); return; }
      router.push('/affiliate-profiles');
    } catch (err) { setError(String((err as Error).message)); }
    finally { setBusy(false); }
  }

  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((s) => ({ ...s, [k]: v }));

  return (
    <div className="mx-auto max-w-4xl p-6">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">
            <span className="font-mono">{p.profileCode}</span>
            <span className="ml-2 font-normal opacity-70">{p.fullName}</span>
          </h1>
          <p className="text-sm opacity-70">
            Owner: {p.owner.name} · Status: {p.status}
          </p>
        </div>
        <Link href="/affiliate-profiles" className="text-sm underline">← Danh sách</Link>
      </header>

      <section className="mb-6">
        <h2 className="mb-2 text-sm font-semibold">Persona (21 fields)</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {(Object.keys(p) as Array<keyof Profile>).filter((k) => !READONLY_KEYS.includes(k) && k !== 'owner' && k !== 'networkAccounts' && k !== 'participations').map((k) => (
            <label key={k} className="flex flex-col gap-1">
              <span className="text-xs opacity-70">{String(k)}</span>
              <input
                value={((p as Record<string, unknown>)[k] as string | null) ?? ''}
                onChange={(e) => set(k, (e.target.value || null) as Profile[typeof k])}
                className="rounded border p-2 text-sm"
              />
            </label>
          ))}
        </div>
        <button onClick={save} disabled={busy} className="mt-3 rounded-md border px-4 py-2 text-sm font-medium underline">
          {busy ? 'Đang lưu...' : 'Lưu'}
        </button>
      </section>

      <section className="mb-6 rounded border p-3">
        <h2 className="mb-2 text-sm font-semibold">Giao Affiliate Profile (D410 · downward only)</h2>
        <p className="mb-2 text-xs opacity-70">
          Chỉ được bàn giao xuống vai thấp hơn (Founder→Leader|Staff · Leader→Staff · never upward).
        </p>
        <div className="flex items-center gap-2">
          <input placeholder="toUserId" value={handoverTarget} onChange={(e) => setHandoverTarget(e.target.value)}
                 className="rounded border p-2 text-sm" />
          <button onClick={handover} disabled={busy} className="rounded-md border px-3 py-2 text-sm underline">
            Giao
          </button>
        </div>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-sm font-semibold">Network accounts ({p.networkAccounts.length})</h2>
        {p.networkAccounts.length === 0 ? (
          <p className="text-sm opacity-70">Chưa có account nào cho persona này.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {p.networkAccounts.map((a) => (
              <li key={a.id}>
                <Link href={`/affiliate-accounts/${a.id}`} className="underline">
                  {a.networkKey}
                  {a.selfHostedOfferId ? ' (self-hosted)' : ' (marketplace)'}
                </Link>
                {a.loginEmail ? <span className="ml-2 text-xs opacity-70">{a.loginEmail}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-sm font-semibold">Participations ({p.participations.length})</h2>
        {p.participations.length === 0 ? (
          <p className="text-sm opacity-70">Chưa tham gia offer nào.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {p.participations.map((pp) => (
              <li key={pp.id}>
                <Link href={`/affiliate-offers/${pp.offer.id}`} className="font-mono underline">
                  {pp.code}
                </Link>
                <span className="ml-2 text-xs opacity-70">
                  {pp.offer.offerName} · {pp.offer.landingDomain}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {error ? (
        <p className="rounded border p-2 text-sm">
          {error}
        </p>
      ) : null}

      <button onClick={archive} disabled={busy || p.status === 'ARCHIVED'} className="mt-6 rounded-md border px-3 py-2 text-sm underline">
        {p.status === 'ARCHIVED' ? 'Đã archived' : 'Archive'}
      </button>
    </div>
  );
}
