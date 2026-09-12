// K-TRAFFIC-V2-β · D386 · /settings/enrichment-providers client shell.
// Mirror D361 /settings/ai-keys panel + K-TRAFFIC-V2-HF-β β-01 extend with
// personal-key CRUD form + list (revoke + rename).
//
// K-TRAFFIC-V2-HF-β · β-02 · viewer-role prop from page.tsx server wrapper —
// the "Bạn là Leader nhưng chưa được Founder tick" text ONLY renders when
// viewerRoleForOwn === 'LEADER'. Defense in depth for the pair with β-03 which
// stops FOUNDER hitting the forbidden-no-capability branch server-side.
//
// D368 SPEC clause 2 · Approve pre-check UX — disable per-row when the approver
// has no delegatable key for that request's provider; alert(hint) fallback for
// races between load and click.
//
// Sections (top → bottom):
//   (1) Header (title + description)
//   (2) Personal enrichment keys CRUD (visible when canOwn === true)
//       · Form: provider select + label + key textarea + scope radio + submit
//       · List: personal + delegated keys with revoke + rename
//   (3) Workspace inbox (LEADER+ · shown when server returns rows)
//   (4) STAFF request section (visible when canOwn === false)

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/shell/icons';
import { ENRICHMENT_PROVIDERS } from '@/lib/enrichment/providers.mjs';

type PersonalKey = {
  id: number;
  provider: string;
  label: string;
  scope: string;
  preview: string;
  lastUsedAt: string | null;
  usageCount: number;
  createdAt: string;
};

type ReceivedGrant = {
  grantId: number;
  enrichmentProviderKeyId: number;
  provider: string;
  label: string;
  enabled: boolean;
  granter: { id: number; name: string; email: string };
  grantedAt: string;
};

type RequestRow = {
  id: number;
  requesterId: number;
  requesterName: string;
  requesterEmail: string;
  provider: string;
  status: string;
  createdAt: string;
};

type KeysState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; personal: PersonalKey[]; received: ReceivedGrant[] }
  | { status: 'error'; message: string };

type InboxState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; rows: RequestRow[]; approverHasKey: Record<string, boolean> }
  | { status: 'forbidden' }
  | { status: 'forbidden-no-capability' }
  | { status: 'error'; message: string };

type FormState = { provider: string; label: string; key: string; scope: 'personal' | 'delegatable' };

type Props = {
  canOwn: boolean;
  viewerRoleForOwn: string;
};

export function EnrichmentProvidersClient({ canOwn, viewerRoleForOwn }: Props) {
  const [keys, setKeys] = useState<KeysState>({ status: 'idle' });
  const [inbox, setInbox] = useState<InboxState>({ status: 'idle' });
  const [form, setForm] = useState<FormState>({
    provider: ENRICHMENT_PROVIDERS[0] ?? '',
    label: '',
    key: '',
    scope: 'personal',
  });
  const [busyKey, setBusyKey] = useState<Record<number, boolean>>({});
  const [busyRow, setBusyRow] = useState<Record<number, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const isLeaderRoleExactly = viewerRoleForOwn === 'LEADER';

  const reloadKeys = useCallback(async () => {
    setKeys({ status: 'loading' });
    try {
      const res = await fetch('/api/enrichment/keys', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as { ok?: boolean; personal?: PersonalKey[]; received?: ReceivedGrant[]; error?: string };
      if (!data.ok) throw new Error(data.error ?? 'server rejected');
      setKeys({ status: 'ready', personal: data.personal ?? [], received: data.received ?? [] });
    } catch (err) {
      setKeys({ status: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }, []);

  const reloadInbox = useCallback(async () => {
    setInbox({ status: 'loading' });
    try {
      const res = await fetch('/api/enrichment/keys/request', { cache: 'no-store' });
      if (res.status === 403) {
        const data = await res.json().catch(() => ({} as { error?: string }));
        if (data?.error === 'forbidden-no-capability') {
          setInbox({ status: 'forbidden-no-capability' });
        } else {
          setInbox({ status: 'forbidden' });
        }
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as { ok?: boolean; requests?: RequestRow[]; approverHasKey?: Record<string, boolean>; error?: string };
      if (!data.ok) throw new Error(data.error ?? 'server rejected');
      setInbox({ status: 'ready', rows: data.requests ?? [], approverHasKey: data.approverHasKey ?? {} });
    } catch (err) {
      setInbox({ status: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }, []);

  useEffect(() => {
    void reloadKeys();
    void reloadInbox();
  }, [reloadKeys, reloadInbox]);

  async function submitForm(ev: React.FormEvent) {
    ev.preventDefault();
    setFormError(null);
    if (!form.provider || !form.label.trim() || !form.key.trim()) {
      setFormError('provider · label · key are required');
      return;
    }
    if (form.key.trim().length < 8) {
      setFormError('key too short (min 8 characters)');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/enrichment/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: form.provider,
          key: form.key.trim(),
          label: form.label.trim(),
          scope: form.scope,
        }),
      });
      const data = await res.json().catch(() => ({} as { ok?: boolean; error?: string }));
      if (!res.ok || !data.ok) {
        setFormError(data.error ?? `HTTP ${res.status}`);
        return;
      }
      setForm({ provider: ENRICHMENT_PROVIDERS[0] ?? '', label: '', key: '', scope: 'personal' });
      void reloadKeys();
    } finally {
      setSubmitting(false);
    }
  }

  async function revokeKey(id: number) {
    if (!confirm('Revoke key này? Grant liên quan sẽ ngừng hoạt động.')) return;
    setBusyKey((b) => ({ ...b, [id]: true }));
    try {
      const res = await fetch(`/api/enrichment/keys/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({} as { ok?: boolean; error?: string }));
      if (!res.ok || !data.ok) {
        alert(`Không revoke được: ${data.error ?? res.status}`);
        return;
      }
      void reloadKeys();
    } finally {
      setBusyKey((b) => ({ ...b, [id]: false }));
    }
  }

  function startRename(id: number, currentLabel: string) {
    setRenamingId(id);
    setRenameDraft(currentLabel);
  }

  async function commitRename(id: number) {
    const nextLabel = renameDraft.trim();
    if (!nextLabel) {
      setRenamingId(null);
      return;
    }
    setBusyKey((b) => ({ ...b, [id]: true }));
    try {
      const res = await fetch(`/api/enrichment/keys/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: nextLabel }),
      });
      const data = await res.json().catch(() => ({} as { ok?: boolean; error?: string }));
      if (!res.ok || !data.ok) {
        alert(`Không rename được: ${data.error ?? res.status}`);
        return;
      }
      setRenamingId(null);
      void reloadKeys();
    } finally {
      setBusyKey((b) => ({ ...b, [id]: false }));
    }
  }

  async function decide(id: number, action: 'approve' | 'reject') {
    setBusyRow((b) => ({ ...b, [id]: true }));
    try {
      const res = await fetch(`/api/enrichment/keys/request/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json().catch(() => ({} as { ok?: boolean; error?: string; hint?: string }));
      if (!res.ok || !data.ok) {
        alert(`Không ${action === 'approve' ? 'duyệt' : 'từ chối'} được: ${data.error ?? res.status}${data.hint ? '\n' + data.hint : ''}`);
        return;
      }
      void reloadInbox();
    } finally {
      setBusyRow((b) => ({ ...b, [id]: false }));
    }
  }

  const providerOptions = useMemo(() => ENRICHMENT_PROVIDERS.map((p) => ({ value: p, label: p })), []);

  return (
    <div style={{ padding: 'var(--sp-6)', maxWidth: 960, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--sp-3)' }}>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 'var(--sp-2)' }}>
          <Icon name="insights" size={20} /> Enrichment Providers
        </h1>
        <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
          Quản lý enrichment provider keys (GoAnyAPI) + duyệt yêu cầu grant.
        </span>
      </div>

      {canOwn && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', padding: 'var(--sp-5)', border: '1px solid var(--border-decorative)', borderRadius: 8, background: 'var(--surface-panel)' }}>
          <strong style={{ fontSize: 14 }}>Thêm personal enrichment key</strong>
          <form onSubmit={submitForm} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
            <div style={{ display: 'flex', gap: 'var(--sp-3)', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)', flex: '1 1 200px' }}>
                <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Provider</span>
                <select
                  value={form.provider}
                  onChange={(e) => setForm((f) => ({ ...f, provider: e.target.value }))}
                  style={{ padding: 'var(--sp-2) var(--sp-3)', fontSize: 13, border: '1px solid var(--border-decorative)', borderRadius: 4, background: 'var(--surface-page)' }}
                >
                  {providerOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)', flex: '2 1 240px' }}>
                <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Label</span>
                <input
                  type="text"
                  value={form.label}
                  onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                  placeholder="VD: goany-team-workspace-1"
                  maxLength={80}
                  style={{ padding: 'var(--sp-2) var(--sp-3)', fontSize: 13, border: '1px solid var(--border-decorative)', borderRadius: 4, background: 'var(--surface-page)' }}
                />
              </label>
            </div>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-1)' }}>
              <span style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>Key value</span>
              <textarea
                value={form.key}
                onChange={(e) => setForm((f) => ({ ...f, key: e.target.value }))}
                placeholder="Paste API key (min 8 characters)"
                rows={2}
                style={{ padding: 'var(--sp-2) var(--sp-3)', fontSize: 12, fontFamily: 'monospace', border: '1px solid var(--border-decorative)', borderRadius: 4, background: 'var(--surface-page)', resize: 'vertical' }}
              />
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-4)', flexWrap: 'wrap' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', fontSize: 12 }}>
                <input
                  type="radio"
                  name="scope"
                  value="personal"
                  checked={form.scope === 'personal'}
                  onChange={() => setForm((f) => ({ ...f, scope: 'personal' }))}
                />
                <span>Personal — chỉ tôi dùng</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', fontSize: 12 }}>
                <input
                  type="radio"
                  name="scope"
                  value="delegatable"
                  checked={form.scope === 'delegatable'}
                  onChange={() => setForm((f) => ({ ...f, scope: 'delegatable' }))}
                />
                <span>Delegatable — cấp xuống người khác được</span>
              </label>
              <div style={{ marginLeft: 'auto' }}>
                <button
                  type="submit"
                  disabled={submitting}
                  style={{
                    padding: 'var(--sp-2) var(--sp-4)',
                    fontSize: 12,
                    fontWeight: 600,
                    background: submitting ? 'var(--surface-sunken)' : 'var(--status-good-bg)',
                    color: submitting ? 'var(--text-secondary)' : 'var(--status-good-fg)',
                    border: '1px solid ' + (submitting ? 'var(--border-decorative)' : 'var(--status-good-border)'),
                    borderRadius: 4,
                    cursor: submitting ? 'not-allowed' : 'pointer',
                  }}
                >{submitting ? 'Đang lưu…' : 'Thêm key'}</button>
              </div>
            </div>
            {formError && (
              <div role="alert" style={{ fontSize: 12, color: 'var(--status-bad-fg)' }}>Lỗi: {formError}</div>
            )}
          </form>
        </section>
      )}

      <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', padding: 'var(--sp-5)', border: '1px solid var(--border-decorative)', borderRadius: 8, background: 'var(--surface-panel)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <strong style={{ fontSize: 14 }}>Personal + Delegated keys</strong>
          <button type="button" onClick={reloadKeys} style={{ padding: 'var(--sp-1) var(--sp-3)', fontSize: 11, background: 'transparent', border: '1px solid var(--border-decorative)', borderRadius: 4, cursor: 'pointer' }}>
            <Icon name="refresh" size={12} /> Tải lại
          </button>
        </div>
        {keys.status === 'loading' && <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Đang tải…</div>}
        {keys.status === 'error' && (
          <div role="alert" style={{ fontSize: 12, color: 'var(--status-bad-fg)' }}>Lỗi: {keys.message}</div>
        )}
        {keys.status === 'ready' && keys.personal.length === 0 && keys.received.length === 0 && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Chưa có key nào.</div>
        )}
        {keys.status === 'ready' && keys.personal.length > 0 && (
          <table className="lp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: 'var(--surface-page)' }}>
                <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'left', fontWeight: 600 }}>PROVIDER</th>
                <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'left', fontWeight: 600 }}>LABEL</th>
                <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'left', fontWeight: 600 }}>PREVIEW</th>
                <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'left', fontWeight: 600 }}>SCOPE</th>
                <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'left', fontWeight: 600 }}>TẠO LÚC</th>
                <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'right', fontWeight: 600 }}>THAO TÁC</th>
              </tr>
            </thead>
            <tbody>
              {keys.personal.map((k) => (
                <tr key={k.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
                  <td style={{ padding: 'var(--sp-2b)', fontFamily: 'monospace' }}>{k.provider}</td>
                  <td style={{ padding: 'var(--sp-2b)' }}>
                    {renamingId === k.id ? (
                      <input
                        type="text"
                        value={renameDraft}
                        autoFocus
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') void commitRename(k.id); if (e.key === 'Escape') setRenamingId(null); }}
                        style={{ padding: 'var(--sp-1) var(--sp-2)', fontSize: 12, border: '1px solid var(--border-decorative)', borderRadius: 4, background: 'var(--surface-page)', width: '100%' }}
                      />
                    ) : (
                      <span>{k.label}</span>
                    )}
                  </td>
                  <td style={{ padding: 'var(--sp-2b)', fontFamily: 'monospace' }}>{k.preview}</td>
                  <td style={{ padding: 'var(--sp-2b)', fontSize: 11 }}>{k.scope}</td>
                  <td style={{ padding: 'var(--sp-2b)', fontSize: 11 }}>{new Date(k.createdAt).toLocaleString('vi-VN')}</td>
                  <td style={{ padding: 'var(--sp-2b)', textAlign: 'right' }}>
                    <div style={{ display: 'flex', gap: 'var(--sp-2)', justifyContent: 'flex-end' }}>
                      {renamingId === k.id ? (
                        <>
                          <button
                            type="button"
                            disabled={busyKey[k.id]}
                            onClick={() => void commitRename(k.id)}
                            style={{ padding: 'var(--sp-1) var(--sp-3)', fontSize: 11, background: 'var(--status-good-bg)', color: 'var(--status-good-fg)', border: '1px solid var(--status-good-border)', borderRadius: 4, cursor: 'pointer' }}
                          >Lưu</button>
                          <button
                            type="button"
                            onClick={() => setRenamingId(null)}
                            style={{ padding: 'var(--sp-1) var(--sp-3)', fontSize: 11, background: 'transparent', border: '1px solid var(--border-decorative)', borderRadius: 4, cursor: 'pointer' }}
                          >Huỷ</button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={busyKey[k.id]}
                            onClick={() => startRename(k.id, k.label)}
                            style={{ padding: 'var(--sp-1) var(--sp-3)', fontSize: 11, background: 'transparent', border: '1px solid var(--border-decorative)', borderRadius: 4, cursor: 'pointer' }}
                          >Rename</button>
                          <button
                            type="button"
                            disabled={busyKey[k.id]}
                            onClick={() => void revokeKey(k.id)}
                            style={{ padding: 'var(--sp-1) var(--sp-3)', fontSize: 11, background: 'var(--status-bad-bg)', color: 'var(--status-bad-fg)', border: '1px solid var(--status-bad-fg)', borderRadius: 4, cursor: busyKey[k.id] ? 'not-allowed' : 'pointer' }}
                          >Revoke</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {keys.status === 'ready' && keys.received.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
            <strong style={{ fontSize: 13 }}>Keys được cấp cho tôi</strong>
            <table className="lp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: 'var(--surface-page)' }}>
                  <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'left', fontWeight: 600 }}>PROVIDER</th>
                  <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'left', fontWeight: 600 }}>LABEL</th>
                  <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'left', fontWeight: 600 }}>CẤP BỞI</th>
                  <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'left', fontWeight: 600 }}>THỜI GIAN</th>
                </tr>
              </thead>
              <tbody>
                {keys.received.map((g) => (
                  <tr key={g.grantId} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
                    <td style={{ padding: 'var(--sp-2b)', fontFamily: 'monospace' }}>{g.provider}</td>
                    <td style={{ padding: 'var(--sp-2b)' }}>{g.label}</td>
                    <td style={{ padding: 'var(--sp-2b)' }}>
                      <div style={{ fontWeight: 500 }}>{g.granter.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{g.granter.email}</div>
                    </td>
                    <td style={{ padding: 'var(--sp-2b)', fontSize: 11 }}>{new Date(g.grantedAt).toLocaleString('vi-VN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', padding: 'var(--sp-5)', border: '1px solid var(--border-decorative)', borderRadius: 8, background: 'var(--surface-panel)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <strong style={{ fontSize: 14 }}>Yêu cầu chờ duyệt (workspace)</strong>
          <button type="button" onClick={reloadInbox} style={{ padding: 'var(--sp-1) var(--sp-3)', fontSize: 11, background: 'transparent', border: '1px solid var(--border-decorative)', borderRadius: 4, cursor: 'pointer' }}>
            <Icon name="refresh" size={12} /> Tải lại
          </button>
        </div>
        {inbox.status === 'loading' && <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Đang tải…</div>}
        {inbox.status === 'forbidden' && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Chỉ Leader/Founder mới thấy danh sách này. Nếu bạn là STAFF và cần enrichment key,
            gửi yêu cầu qua modal ở /traffic-analysis hoặc ProfileTab offer.
          </div>
        )}
        {inbox.status === 'forbidden-no-capability' && isLeaderRoleExactly && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Bạn là Leader nhưng chưa được Founder tick quyền <code>enrich-key-approve</code>. Đề nghị Founder cấp quyền qua PC v2.
          </div>
        )}
        {inbox.status === 'forbidden-no-capability' && !isLeaderRoleExactly && (
          <div role="alert" style={{ fontSize: 12, color: 'var(--status-bad-fg)' }}>
            Server trả forbidden-no-capability cho vai {viewerRoleForOwn || 'không xác định'} — đây là lỗi luồng, không nên xảy ra. Nhắn Master để kiểm tra HF-β-03.
          </div>
        )}
        {inbox.status === 'error' && (
          <div role="alert" style={{ fontSize: 12, color: 'var(--status-bad-fg)' }}>Lỗi: {inbox.message}</div>
        )}
        {inbox.status === 'ready' && inbox.rows.length === 0 && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Không có yêu cầu chờ duyệt.</div>
        )}
        {inbox.status === 'ready' && inbox.rows.length > 0 && (
          <table className="lp-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: 'var(--surface-page)' }}>
                <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'left', fontWeight: 600 }}>NGƯỜI YÊU CẦU</th>
                <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'left', fontWeight: 600 }}>PROVIDER</th>
                <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'left', fontWeight: 600 }}>THỜI GIAN</th>
                <th style={{ padding: 'var(--sp-2) var(--sp-2b)', textAlign: 'right', fontWeight: 600 }}>THAO TÁC</th>
              </tr>
            </thead>
            <tbody>
              {inbox.rows.map((r) => {
                const canApproveThisRow = inbox.approverHasKey[r.provider] === true;
                return (
                  <tr key={r.id} style={{ borderBottom: '1px solid var(--border-decorative)' }}>
                    <td style={{ padding: 'var(--sp-2b)' }}>
                      <div style={{ fontWeight: 500 }}>{r.requesterName}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{r.requesterEmail}</div>
                    </td>
                    <td style={{ padding: 'var(--sp-2b)', fontFamily: 'monospace' }}>{r.provider}</td>
                    <td style={{ padding: 'var(--sp-2b)', fontSize: 11 }}>{new Date(r.createdAt).toLocaleString('vi-VN')}</td>
                    <td style={{ padding: 'var(--sp-2b)', textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: 'var(--sp-2)', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          disabled={busyRow[r.id] || !canApproveThisRow}
                          onClick={() => decide(r.id, 'approve')}
                          title={canApproveThisRow ? undefined : `Cài Personal Key ${r.provider} scope=delegatable trước để approve`}
                          style={{
                            padding: 'var(--sp-1) var(--sp-3)',
                            fontSize: 11,
                            background: canApproveThisRow ? 'var(--status-good-bg)' : 'var(--surface-sunken)',
                            color: canApproveThisRow ? 'var(--status-good-fg)' : 'var(--text-secondary)',
                            border: '1px solid ' + (canApproveThisRow ? 'var(--status-good-border)' : 'var(--border-decorative)'),
                            borderRadius: 4,
                            cursor: (busyRow[r.id] || !canApproveThisRow) ? 'not-allowed' : 'pointer',
                          }}
                        >Approve</button>
                        <button
                          type="button"
                          disabled={busyRow[r.id]}
                          onClick={() => decide(r.id, 'reject')}
                          style={{
                            padding: 'var(--sp-1) var(--sp-3)',
                            fontSize: 11,
                            background: 'var(--status-bad-bg)',
                            color: 'var(--status-bad-fg)',
                            border: '1px solid var(--status-bad-fg)',
                            borderRadius: 4,
                            cursor: busyRow[r.id] ? 'not-allowed' : 'pointer',
                          }}
                        >Reject</button>
                      </div>
                      {!canApproveThisRow && (
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 'var(--sp-1)', textAlign: 'right' }}>
                          Cài Personal Key {r.provider} scope=delegatable trước để approve.
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {!canOwn && (
        <section style={{ padding: 'var(--sp-5)', border: '1px solid var(--border-decorative)', borderRadius: 8, background: 'var(--surface-panel)', fontSize: 12, color: 'var(--text-secondary)' }}>
          <strong style={{ fontSize: 13, color: 'var(--text-primary)' }}>Không thể sở hữu personal key</strong>
          <p style={{ marginTop: 'var(--sp-2)' }}>
            Role hiện tại của bạn không được phép cài personal enrichment key. Mở modal
            ở /traffic-analysis hoặc ProfileTab offer để gửi yêu cầu Leader/Founder cấp key.
          </p>
        </section>
      )}
    </div>
  );
}
