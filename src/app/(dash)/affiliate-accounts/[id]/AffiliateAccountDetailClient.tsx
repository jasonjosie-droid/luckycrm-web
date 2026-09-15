// K-AFFPROFILE-PAGES-V2 · kỳ 3 · γ (w-app-g) · 2026-09-15 · Chi tiết tab body
// Client wrapper for /affiliate-accounts/[id]?tab=details — split -5e Fix #2:
//   `.aac-card--info`  (6 fields · read-only default · Sửa-mode edit form)
//   `.aac-card--vault` (password vault · reveal + 30s auto-remask · -5e Fix #8)
// PATCH `/api/affiliate-accounts/[id]` for info · POST `/reveal-password` for
// vault (kỳ 1 M2 endpoints · both landed).

'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MSIcon } from '@/components/shell/icons';
import { FormGroup } from '@/components/master-data-detail';

type Initial = {
  id: number;
  networkKey: string;
  networkName: string;
  selfHostedOfferId: number | null;
  loginEmail: string | null;
  payoutMethod: string | null;
  payoutDestination: string | null;
  approvalStatus: string | null;
  note: string | null;
  registeredAt: string | null;
  hasPassword: boolean;
  passwordUpdatedAt: string;
};

const EDITABLE_KEYS = ['loginEmail', 'payoutMethod', 'payoutDestination', 'approvalStatus', 'registeredAt', 'note'] as const;
type EditableKey = (typeof EDITABLE_KEYS)[number];

const REVEAL_TTL_MS = 30_000; // -5e Fix #2 · Q-84-08 · 30s auto-remask

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()}`;
}

// HTML5 <input type="date"> value shape (YYYY-MM-DD) from an ISO datetime.
function toDateInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function AffiliateAccountDetailClient({
  initial,
  canReveal,
  canManage,
  editMode,
}: {
  initial: Initial;
  canReveal: boolean;
  canManage: boolean;
  editMode: boolean;
}) {
  const router = useRouter();
  const [a, setA] = useState<Initial>(initial);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [reveal, setReveal] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function set<K extends EditableKey>(k: K, v: Initial[K]) {
    setA((s) => ({ ...s, [k]: v }));
    setDirty(true);
  }

  async function saveInfo() {
    if (!dirty || busy) return;
    setBusy(true); setError(null);
    try {
      const body: Record<string, unknown> = {};
      for (const k of EDITABLE_KEYS) body[k] = a[k];
      const res = await fetch(`/api/affiliate-accounts/${a.id}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) {
        setError(j?.error ?? `HTTP ${res.status}`);
        return;
      }
      setDirty(false);
      router.refresh();
      // Exit edit mode after successful save.
      router.push(`/affiliate-accounts/${a.id}?tab=details`);
    } catch (err) {
      setError(String((err as Error).message));
    } finally {
      setBusy(false);
    }
  }

  function scheduleRemask() {
    if (timerRef.current != null) clearTimeout(timerRef.current);
    if (tickRef.current != null) clearInterval(tickRef.current);
    setRemainingSec(Math.floor(REVEAL_TTL_MS / 1000));
    tickRef.current = setInterval(() => {
      setRemainingSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    timerRef.current = setTimeout(() => {
      setReveal(null);
      setRemainingSec(0);
      if (tickRef.current != null) { clearInterval(tickRef.current); tickRef.current = null; }
    }, REVEAL_TTL_MS);
  }

  async function revealPassword() {
    if (busy || !a.hasPassword || !canReveal) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/affiliate-accounts/${a.id}/reveal-password`, {
        method: 'POST',
        credentials: 'include',
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) {
        setError(j?.error === 'forbidden' ? 'Chỉ Founder trở lên được xem mật khẩu' : (j?.error ?? `HTTP ${res.status}`));
        return;
      }
      setReveal(j.password);
      scheduleRemask();
    } catch (err) {
      setError(String((err as Error).message));
    } finally {
      setBusy(false);
    }
  }

  function remaskNow() {
    if (timerRef.current != null) { clearTimeout(timerRef.current); timerRef.current = null; }
    if (tickRef.current != null) { clearInterval(tickRef.current); tickRef.current = null; }
    setReveal(null);
    setRemainingSec(0);
  }

  useEffect(() => {
    return () => {
      if (timerRef.current != null) clearTimeout(timerRef.current);
      if (tickRef.current != null) clearInterval(tickRef.current);
    };
  }, []);

  const readOnly = !editMode || !canManage;

  return (
    <>
      {/* Card 1 · info (6 fields) */}
      <div className="aac-card aac-card--info">
        <div className="aac-card-header">
          <h3 className="aac-card-title">
            <MSIcon name="badge" size={16} /> Thông tin đăng ký
          </h3>
          {editMode ? (
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="aac-btn aac-btn-fill"
                type="button"
                disabled={busy || !dirty}
                onClick={saveInfo}
              >
                {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
              <a
                className="aac-btn aac-btn-line"
                href={`/affiliate-accounts/${a.id}?tab=details`}
              >
                Huỷ
              </a>
            </div>
          ) : canManage ? (
            <a
              className="aac-btn aac-btn-line"
              href={`/affiliate-accounts/${a.id}?tab=details&edit=1`}
            >
              <MSIcon name="edit" size={14} /> Sửa
            </a>
          ) : null}
        </div>
        <div className="aac-card-body">
          <FormGroup variant="aac" title="Đăng nhập">
            <label className="aac-form-field">
              <span className="aac-form-label">Login email</span>
              {readOnly ? (
                <span className="aac-form-value">{a.loginEmail ?? '—'}</span>
              ) : (
                <input
                  className="aac-form-input-shape"
                  type="email"
                  value={a.loginEmail ?? ''}
                  onChange={(e) => set('loginEmail', e.target.value || null)}
                />
              )}
            </label>
            <label className="aac-form-field">
              <span className="aac-form-label">Trạng thái duyệt</span>
              {readOnly ? (
                <span className="aac-form-value">{a.approvalStatus ?? '—'}</span>
              ) : (
                <select
                  className="aac-form-input-shape"
                  value={a.approvalStatus ?? ''}
                  onChange={(e) => set('approvalStatus', e.target.value || null)}
                >
                  <option value="">— chưa chọn —</option>
                  <option value="approved">approved</option>
                  <option value="pending">pending</option>
                  <option value="rejected">rejected</option>
                </select>
              )}
            </label>
          </FormGroup>

          <FormGroup variant="aac" title="Thanh toán">
            <label className="aac-form-field">
              <span className="aac-form-label">Payout method</span>
              {readOnly ? (
                <span className="aac-form-value">{a.payoutMethod ?? '—'}</span>
              ) : (
                <input
                  className="aac-form-input-shape"
                  type="text"
                  value={a.payoutMethod ?? ''}
                  onChange={(e) => set('payoutMethod', e.target.value || null)}
                />
              )}
            </label>
            <label className="aac-form-field">
              <span className="aac-form-label">Payout destination</span>
              {readOnly ? (
                <span className="aac-form-value">{a.payoutDestination ?? '—'}</span>
              ) : (
                <input
                  className="aac-form-input-shape"
                  type="text"
                  value={a.payoutDestination ?? ''}
                  onChange={(e) => set('payoutDestination', e.target.value || null)}
                />
              )}
            </label>
          </FormGroup>

          <FormGroup variant="aac" title="Ngày & Ghi chú">
            <label className="aac-form-field">
              <span className="aac-form-label">Đăng ký tại {a.networkName}</span>
              {readOnly ? (
                <span className="aac-form-value">{fmtDate(a.registeredAt)}</span>
              ) : (
                <input
                  className="aac-form-input-shape"
                  type="date"
                  value={toDateInput(a.registeredAt)}
                  onChange={(e) => set('registeredAt', e.target.value ? new Date(e.target.value).toISOString() : null)}
                />
              )}
            </label>
            <label className="aac-form-field" data-full="true">
              <span className="aac-form-label">Ghi chú</span>
              {readOnly ? (
                <span className="aac-form-value">{a.note ?? '—'}</span>
              ) : (
                <textarea
                  className="aac-form-input-shape"
                  rows={3}
                  value={a.note ?? ''}
                  onChange={(e) => set('note', e.target.value || null)}
                />
              )}
            </label>
          </FormGroup>

          {error ? (
            <div style={{ color: 'var(--aac-danger)', fontSize: 12, marginTop: 8 }}>{error}</div>
          ) : null}
        </div>
      </div>

      {/* Card 2 · vault (password reveal · -5e Fix #8 · reveal INSIDE card only) */}
      <div className="aac-card aac-card--vault">
        <div className="aac-card-header">
          <h3 className="aac-card-title">
            <MSIcon name="lock" size={16} /> Password vault
          </h3>
          <span className="aac-card-title-badge">FOUNDER+ · AES-GCM · reveal ghi audit</span>
        </div>
        <div className="aac-card-body">
          <div className="aac-vault-body">
            <div className="aac-vault-row">
              <span className="aac-vault-row-label">Mật khẩu đăng nhập {a.networkName}</span>
              <span className="aac-vault-row-name">
                {a.hasPassword ? `Đã set · lần cuối cập nhật ${fmtDate(a.passwordUpdatedAt)}` : 'Chưa set'}
              </span>
              {reveal ? (
                <span className="aac-vault-row-hint">
                  Đang hiển thị · tự ẩn sau {remainingSec}s
                </span>
              ) : null}
            </div>
            <input
              type={reveal ? 'text' : 'password'}
              className="aac-vault-input"
              value={reveal ?? (a.hasPassword ? '••••••••••••' : '')}
              readOnly
              aria-label="password vault"
            />
            {canReveal && a.hasPassword ? (
              reveal ? (
                <button
                  type="button"
                  className="aac-btn aac-btn-line"
                  onClick={remaskNow}
                  disabled={busy}
                >
                  <MSIcon name="lock" size={16} /> Ẩn ngay
                </button>
              ) : (
                <button
                  type="button"
                  className="aac-btn aac-btn-danger"
                  onClick={revealPassword}
                  disabled={busy}
                >
                  <MSIcon name="visibility" size={16} /> Reveal
                </button>
              )
            ) : (
              <button
                type="button"
                className="aac-btn aac-btn-danger"
                disabled
                title={a.hasPassword ? 'FOUNDER+ only' : 'Chưa set mật khẩu'}
              >
                <MSIcon name="visibility" size={16} /> Reveal
              </button>
            )}
          </div>
          <div className="aac-vault-note">
            Mọi lần reveal ghi audit log: `ACCOUNT.PASSWORD_REVEAL` với actor + timestamp.
            Password mask short-circuit (Q-84-08 · D104) chặn plaintext bao giờ lộ trên bảng Lịch sử.
            Audit destination = `AuditLog` Founder+ visible (D442 · Jason phán 15/09 · Q-AUD-03 LỐI A) · non-Founder chỉ thấy reveal do chính mình thực hiện.
          </div>
        </div>
      </div>
    </>
  );
}
