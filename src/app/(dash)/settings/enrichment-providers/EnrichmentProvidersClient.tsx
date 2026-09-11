// K-TRAFFIC-V2-β · D386 · /settings/enrichment-providers client shell.
// Mirror D361 /settings/ai-keys panel byte-for-byte (rename + capability gate
// via D394 · Leader without Founder-granted 'enrich-key-approve' capability
// gets 403 forbidden-no-capability from GET /api/enrichment/keys/request).
//
// D368 SPEC clause 2 · Approve pre-check UX (mirror precedent) — disable the
// Approve button per-row when the approver has no delegatable key for that
// request's provider; the post-click `alert(hint)` fallback below (decide()
// catch) is kept as a safety net for races between load and click.
//
// Two sections:
//   (1) Own PENDING requests (STAFF-initiated) with Cancel button (post-γ).
//   (2) Workspace inbox (LEADER + capability) — PENDING requests with Approve/Reject.
//
// Approve flow: PATCH /api/enrichment/keys/request/[id] { action: 'approve' } →
// creates EnrichmentProviderKeyGrant from responder's delegatable personal key +
// resolves Alert.

'use client';

import { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/shell/icons';

type RequestRow = {
  id: number;
  requesterId: number;
  requesterName: string;
  requesterEmail: string;
  provider: string;
  status: string;
  createdAt: string;
};

type InboxState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; rows: RequestRow[]; approverHasKey: Record<string, boolean> }
  | { status: 'forbidden' }
  | { status: 'forbidden-no-capability' }
  | { status: 'error'; message: string };

export function EnrichmentProvidersClient() {
  const [inbox, setInbox] = useState<InboxState>({ status: 'idle' });
  const [busy, setBusy] = useState<Record<number, boolean>>({});

  const reload = useCallback(async () => {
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

  useEffect(() => { void reload(); }, [reload]);

  async function decide(id: number, action: 'approve' | 'reject') {
    setBusy((b) => ({ ...b, [id]: true }));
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
      void reload();
    } finally {
      setBusy((b) => ({ ...b, [id]: false }));
    }
  }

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

      <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)', padding: 'var(--sp-5)', border: '1px solid var(--border-decorative)', borderRadius: 8, background: 'var(--surface-panel)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <strong style={{ fontSize: 14 }}>Yêu cầu chờ duyệt (workspace)</strong>
          <button type="button" onClick={reload} style={{ padding: 'var(--sp-1) var(--sp-3)', fontSize: 11, background: 'transparent', border: '1px solid var(--border-decorative)', borderRadius: 4, cursor: 'pointer' }}>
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
        {inbox.status === 'forbidden-no-capability' && (
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            Bạn là Leader nhưng chưa được Founder tick quyền <code>enrich-key-approve</code>. Đề nghị Founder cấp quyền qua PC v2.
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
                // D368 SPEC clause 2 · pre-check the approver has a delegatable
                // key for this row's provider. Server returns approverHasKey
                // keyed by provider; missing key ⇒ disable + inline hint.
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
                          disabled={busy[r.id] || !canApproveThisRow}
                          onClick={() => decide(r.id, 'approve')}
                          title={canApproveThisRow ? undefined : `Cài Personal Key ${r.provider} scope=delegatable trước để approve`}
                          style={{
                            padding: 'var(--sp-1) var(--sp-3)',
                            fontSize: 11,
                            background: canApproveThisRow ? 'var(--status-good-bg)' : 'var(--surface-sunken)',
                            color: canApproveThisRow ? 'var(--status-good-fg)' : 'var(--text-secondary)',
                            border: '1px solid ' + (canApproveThisRow ? 'var(--status-good-border)' : 'var(--border-decorative)'),
                            borderRadius: 4,
                            cursor: (busy[r.id] || !canApproveThisRow) ? 'not-allowed' : 'pointer',
                          }}
                        >Approve</button>
                        <button
                          type="button"
                          disabled={busy[r.id]}
                          onClick={() => decide(r.id, 'reject')}
                          style={{
                            padding: 'var(--sp-1) var(--sp-3)',
                            fontSize: 11,
                            background: 'var(--status-bad-bg)',
                            color: 'var(--status-bad-fg)',
                            border: '1px solid var(--status-bad-fg)',
                            borderRadius: 4,
                            cursor: busy[r.id] ? 'not-allowed' : 'pointer',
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

      <section style={{ padding: 'var(--sp-5)', border: '1px solid var(--border-decorative)', borderRadius: 8, background: 'var(--surface-panel)', fontSize: 12, color: 'var(--text-secondary)' }}>
        <strong style={{ fontSize: 13, color: 'var(--text-primary)' }}>Personal enrichment provider keys</strong>
        <p style={{ marginTop: 'var(--sp-2)' }}>
          Personal enrichment provider keys — <code>GET/POST /api/enrichment/keys</code> ·{' '}
          <code>DELETE /api/enrichment/keys/[id]</code>. Panel này focus D386 grant-request workflow.
        </p>
      </section>
    </div>
  );
}
