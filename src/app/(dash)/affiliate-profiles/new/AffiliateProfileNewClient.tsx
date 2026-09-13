// K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D399 · D400 · D436
// 21-field create form for AffiliateProfile. Minimal styling — kỳ 3
// K-AFFPROFILE-PAGES-V2 restyles per Jason's .dc.html.

'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Link from 'next/link';

type FormState = {
  fullName: string;
  firstName: string;
  lastName: string;
  mail: string;
  paypalMail: string;
  address1: string;
  phone1: string;
  address2: string;
  phone2: string;
  facebook: string;
  instagram: string;
  youtube: string;
  tiktok: string;
  twitter: string;
  linkedin: string;
  companyName: string;
  companyWebsite: string;
  aboutMe: string;
  howPromote: string;
  whyJoin: string;
};

const INITIAL: FormState = {
  fullName: '', firstName: '', lastName: '', mail: '', paypalMail: '',
  address1: '', phone1: '', address2: '', phone2: '',
  facebook: '', instagram: '', youtube: '', tiktok: '', twitter: '', linkedin: '',
  companyName: '', companyWebsite: '',
  aboutMe: '', howPromote: '', whyJoin: '',
};

const FIELD_META: Array<{ k: keyof FormState; label: string; type?: 'text' | 'textarea' | 'email' | 'tel'; required?: boolean; hint?: string }> = [
  { k: 'fullName', label: 'Full Name', required: true, hint: 'Máy sinh code từ đây · D436 (Nguyễn Văn Minh → NVMINH-01)' },
  { k: 'firstName', label: 'First Name' },
  { k: 'lastName', label: 'Last Name' },
  { k: 'mail', label: 'Mail', type: 'email' },
  { k: 'paypalMail', label: 'Paypal Mail', type: 'email' },
  { k: 'address1', label: 'Address 1 [US/CA]' },
  { k: 'phone1', label: 'Phone 1', type: 'tel' },
  { k: 'address2', label: 'Address 2 [HK/SG]' },
  { k: 'phone2', label: 'Phone 2', type: 'tel' },
  { k: 'facebook', label: 'Facebook' },
  { k: 'instagram', label: 'Instagram' },
  { k: 'youtube', label: 'Youtube' },
  { k: 'tiktok', label: 'Tiktok' },
  { k: 'twitter', label: 'Twitter' },
  { k: 'linkedin', label: 'Linkedin' },
  { k: 'companyName', label: 'Company Name' },
  { k: 'companyWebsite', label: 'Company Website' },
  { k: 'aboutMe', label: 'About Me', type: 'textarea' },
  { k: 'howPromote', label: 'How would you promote our product?', type: 'textarea' },
  { k: 'whyJoin', label: 'Why interested in joining?', type: 'textarea' },
];

export function AffiliateProfileNewClient() {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(INITIAL);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((s) => ({ ...s, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.fullName.trim()) { setError('Cần Full Name (bắt buộc)'); return; }
    setBusy(true); setError(null);
    try {
      const res = await fetch('/api/affiliate-profiles', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) {
        setError(j?.error ?? `HTTP ${res.status}`);
        return;
      }
      router.push(`/affiliate-profiles/${j.profile.id}`);
    } catch (err) {
      setError(String((err as Error).message));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl p-6">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Tạo Affiliate Profile mới</h1>
          <p className="text-sm opacity-70">
            21 trường persona · owner = bạn (session) · code máy sinh (D400 · D436 · không nhập tay).
          </p>
        </div>
        <Link href="/affiliate-profiles" className="text-sm underline">← Danh sách</Link>
      </header>

      <form onSubmit={submit} className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {FIELD_META.map((f) => (
          <label key={f.k} className={f.type === 'textarea' ? 'flex flex-col gap-1 md:col-span-2' : 'flex flex-col gap-1'}>
            <span className="text-xs opacity-70">
              {f.label}{f.required ? ' *' : ''}
            </span>
            {f.type === 'textarea' ? (
              <textarea
                rows={3}
                value={form[f.k]}
                onChange={(e) => set(f.k, e.target.value)}
                className="rounded border p-2 text-sm"
              />
            ) : (
              <input
                type={f.type ?? 'text'}
                value={form[f.k]}
                onChange={(e) => set(f.k, e.target.value)}
                required={f.required}
                className="rounded border p-2 text-sm"
              />
            )}
            {f.hint ? (
              <span className="text-[11px] opacity-70">{f.hint}</span>
            ) : null}
          </label>
        ))}

        {error ? (
          <p className="md:col-span-2 rounded border p-2 text-sm">
            {error}
          </p>
        ) : null}

        <div className="md:col-span-2 mt-2 flex items-center gap-2">
          <button type="submit" disabled={busy} className="rounded-md border px-4 py-2 text-sm font-medium underline">
            {busy ? 'Đang tạo...' : 'Tạo profile'}
          </button>
          <Link href="/affiliate-profiles" className="text-sm underline">Huỷ</Link>
        </div>
      </form>
    </div>
  );
}
