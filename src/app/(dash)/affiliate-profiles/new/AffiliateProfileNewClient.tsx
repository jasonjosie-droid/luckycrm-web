// K-AFFPROFILE-PAGES-V2 · kỳ 3 · β (w-app-b · 2026-09-15) · Canvas 1 /new
// AffiliateProfileNewClient — 21-field 6-FormGroup 2-column create wizard.
// Reuses `.app-*` class layer + FormGroup shared component. Server auto-
// generates profileCode per D436 (first-name form NVMINH-01).

'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import Link from 'next/link';
import { FormGroup } from '@/components/master-data-detail';
import { MSIcon } from '@/components/shell/icons';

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

const GROUPS: Array<{ title: string; fields: Array<{ k: keyof FormState; label: string; required?: boolean; textarea?: boolean; wide?: boolean; type?: string; hint?: string }> }> = [
  {
    title: 'Basic',
    fields: [
      { k: 'fullName', label: 'Full Name *', required: true, wide: true, hint: 'Máy sinh code từ đây · D436 (Nguyễn Văn Minh → NVMINH-01)' },
      { k: 'firstName', label: 'First Name' },
      { k: 'lastName', label: 'Last Name' },
    ],
  },
  {
    title: 'Contact',
    fields: [
      { k: 'mail', label: 'Mail', type: 'email' },
      { k: 'paypalMail', label: 'PayPal Mail', type: 'email' },
      { k: 'phone1', label: 'Phone 1', type: 'tel' },
      { k: 'phone2', label: 'Phone 2', type: 'tel' },
    ],
  },
  {
    title: 'Address',
    fields: [
      { k: 'address1', label: 'Address 1 (US/CA)', wide: true },
      { k: 'address2', label: 'Address 2 (HK/SG)', wide: true },
    ],
  },
  {
    title: 'Social',
    fields: [
      { k: 'facebook', label: 'Facebook' },
      { k: 'instagram', label: 'Instagram' },
      { k: 'youtube', label: 'Youtube' },
      { k: 'tiktok', label: 'Tiktok' },
      { k: 'twitter', label: 'Twitter' },
      { k: 'linkedin', label: 'Linkedin' },
    ],
  },
  {
    title: 'Company',
    fields: [
      { k: 'companyName', label: 'Company Name' },
      { k: 'companyWebsite', label: 'Company Website' },
    ],
  },
  {
    title: 'Story',
    fields: [
      { k: 'aboutMe', label: 'About Me', textarea: true, wide: true },
      { k: 'howPromote', label: 'How would you promote our product?', textarea: true, wide: true },
      { k: 'whyJoin', label: 'Why interested in joining?', textarea: true, wide: true },
    ],
  },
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
    <div className="app-shell">
      <nav className="app-breadcrumb">
        <Link href="/">Operations</Link>
        <span className="app-crumb-sep">›</span>
        <Link href="/affiliate-profiles">Affiliate Profiles</Link>
        <span className="app-crumb-sep">›</span>
        <span>Tạo mới</span>
      </nav>

      <div className="app-list-header">
        <div>
          <h1 className="app-title">Tạo Affiliate Profile mới</h1>
          <p className="app-subtitle">
            21 trường persona · owner = bạn (session) · code máy sinh (D400 · D436 · không nhập tay).
          </p>
        </div>
        <div className="app-toolbar-right">
          <Link href="/affiliate-profiles" className="app-btn app-btn-line">
            Huỷ
          </Link>
        </div>
      </div>

      <form onSubmit={submit}>
        {GROUPS.map((g, gi) => (
          <FormGroup variant="app" key={g.title} title={g.title} delay={0.03 * gi + 0.05}>
            {g.fields.map((f) => (
              <label key={String(f.k)} className="app-form-field" data-wide={f.wide ? 'true' : undefined}>
                <span className="app-form-label">{f.label}</span>
                {f.textarea ? (
                  <textarea
                    className="app-form-input-shape"
                    data-textarea="true"
                    value={form[f.k]}
                    onChange={(e) => set(f.k, e.target.value)}
                    rows={3}
                  />
                ) : (
                  <input
                    className="app-form-input-shape"
                    type={f.type ?? 'text'}
                    value={form[f.k]}
                    onChange={(e) => set(f.k, e.target.value)}
                    required={f.required}
                  />
                )}
                {f.hint ? (
                  <span style={{ fontSize: 10.5, color: 'var(--app-mute)' }}>{f.hint}</span>
                ) : null}
              </label>
            ))}
          </FormGroup>
        ))}

        {error ? (
          <div className="app-placeholder-note" style={{ borderLeftColor: 'var(--app-pill-refunded-fg)', background: 'var(--app-pill-refunded-bg)', color: 'var(--app-pill-refunded-fg)' }}>
            {error}
          </div>
        ) : null}

        <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <button type="submit" className="app-btn app-btn-fill" disabled={busy || !form.fullName.trim()}>
            <MSIcon name="save" size={14} /> {busy ? 'Đang tạo…' : 'Tạo profile'}
          </button>
          <Link href="/affiliate-profiles" className="app-btn app-btn-line">Huỷ</Link>
        </div>
      </form>
    </div>
  );
}
