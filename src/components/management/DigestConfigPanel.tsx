'use client';

// K3c-ACT-UI (2026-08-29 · D297·D301·D307·D128) — Digest Telegram CRUD panel.
//
// FOUNDER edit · non-Founder gate-holders view-only (read config, banner disabled).
// P10 khuôn D128 (K7c-γ FOUNDER-only sheet link): banner đỏ khi đổi chatId
// (channel identity change · người dùng phải confirm trước POST).

import { useCallback, useEffect, useState } from 'react';
import { fmtDateTime } from '@/lib/format';

type DigestConfig = {
  id: number;
  workspaceId: number | null;
  name: string;
  kind: string;
  chatId: string;
  botTokenPreview: string;
  scheduleTime: string | null;
  enabled: boolean;
  lastSentAt: string | null;
  createdAt: string;
  updatedAt: string;
};

type FetchResponse = {
  config: DigestConfig | null;
  canEdit: boolean;
};

type Props = {
  canEdit: boolean;
};

export default function DigestConfigPanel({ canEdit }: Props) {
  const [config, setConfig] = useState<DigestConfig | null>(null);
  const [serverCanEdit, setServerCanEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chatId, setChatId] = useState('');
  const [scheduleTime, setScheduleTime] = useState('13:00');
  const [botToken, setBotToken] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/management/digest', { cache: 'no-store' });
      if (!res.ok) {
        setError(`HTTP ${res.status}`);
        return;
      }
      const data = (await res.json()) as FetchResponse;
      setConfig(data.config);
      setServerCanEdit(!!data.canEdit);
      if (data.config) {
        setChatId(data.config.chatId);
        setScheduleTime(data.config.scheduleTime ?? '13:00');
        setEnabled(!!data.config.enabled);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'unknown');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const channelChanged = config != null && chatId !== config.chatId;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (channelChanged) {
      const ok = window.confirm(
        `Đổi channel Telegram từ "${config?.chatId}" sang "${chatId}"?\n` +
        `Digest sẽ gửi vào channel MỚI kể từ lần kế tiếp.`,
      );
      if (!ok) return;
    }
    setSaving(true);
    setSavedNote(null);
    setError(null);
    try {
      const body: Record<string, unknown> = { chatId, scheduleTime, enabled };
      if (botToken) body.botToken = botToken;
      const res = await fetch('/api/management/digest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || `HTTP ${res.status}`);
      } else {
        setConfig(data.config);
        setBotToken('');
        setSavedNote(data.channelChanged ? 'Đã lưu · channel MỚI.' : 'Đã lưu.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'unknown');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p style={hintStyle}>Đang tải cấu hình digest…</p>;

  return (
    <div style={panelStyle}>
      <h2 style={h2Style}>Digest Telegram</h2>
      <p style={hintStyle}>
        Gửi tóm tắt nhật ký hằng ngày lên channel Telegram (Asia/Ho_Chi_Minh · mặc định 13:00).
      </p>
      {error && <p style={errorStyle}>Lỗi: {error}</p>}
      {config && (
        <p style={hintStyle}>
          Đang bật: <strong>{config.enabled ? 'CÓ' : 'KHÔNG'}</strong> · channel: <code>{config.chatId}</code>
          {' · '}token: <code>{config.botTokenPreview}</code>
          {config.lastSentAt && (
            <> · lần gửi cuối: {fmtDateTime(config.lastSentAt)}</>
          )}
        </p>
      )}
      {!canEdit && !serverCanEdit && (
        <p style={hintStyle}>Chỉ FOUNDER mới được sửa cấu hình digest.</p>
      )}
      {canEdit && (
        <form onSubmit={save} style={formStyle}>
          <label style={labelStyle}>
            Chat ID
            <input
              type="text"
              value={chatId}
              onChange={(e) => setChatId(e.target.value.trim())}
              placeholder="-100XXXXXXXXXX hoặc @channel"
              required
              style={inputStyle}
            />
          </label>
          <label style={labelStyle}>
            Giờ gửi (HH:MM · Asia/Ho_Chi_Minh)
            <input
              type="time"
              value={scheduleTime}
              onChange={(e) => setScheduleTime(e.target.value)}
              required
              style={inputStyle}
            />
          </label>
          <label style={labelStyle}>
            Bot token {config ? '(để trống nếu không đổi)' : ''}
            <input
              type="password"
              value={botToken}
              onChange={(e) => setBotToken(e.target.value.trim())}
              placeholder={config ? '••••••' : 'bot token mới'}
              autoComplete="off"
              style={inputStyle}
            />
          </label>
          <label style={{ ...labelStyle, flexDirection: 'row', alignItems: 'center', gap: '8px' }}>
            <input
              type="checkbox"
              className="lp-checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            Bật digest
          </label>
          {channelChanged && (
            <div style={bannerStyle} role="alert">
              <strong>Cảnh báo:</strong> Bạn đang đổi channel từ <code>{config?.chatId}</code> sang <code>{chatId}</code>. Lần
              gửi tiếp theo sẽ vào channel MỚI.
            </div>
          )}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button type="submit" disabled={saving} style={btnPrimaryStyle}>
              {saving ? 'Đang lưu…' : 'Lưu cấu hình'}
            </button>
            {savedNote && <span style={{ color: 'var(--status-good-fg)' }}>{savedNote}</span>}
          </div>
        </form>
      )}
    </div>
  );
}

const panelStyle: React.CSSProperties = {
  border: '1px solid var(--border-decorative)',
  borderRadius: '6px',
  padding: '16px',
  background: 'var(--surface-raised)',
};
const h2Style: React.CSSProperties = { fontSize: '16px', margin: '0 0 8px 0' };
const hintStyle: React.CSSProperties = { color: 'var(--text-secondary)', fontSize: '13px', margin: '4px 0' };
const errorStyle: React.CSSProperties = { color: 'var(--status-bad-fg)', fontSize: '13px', margin: '4px 0' };
const formStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  marginTop: '12px',
  maxWidth: '480px',
};
const labelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  fontSize: '13px',
  color: 'var(--text-primary)',
};
const inputStyle: React.CSSProperties = {
  padding: '6px 8px',
  border: '1px solid var(--border-decorative)',
  borderRadius: '4px',
  marginTop: '4px',
  fontSize: '14px',
};
const btnPrimaryStyle: React.CSSProperties = {
  padding: '8px 16px',
  border: 'none',
  borderRadius: '4px',
  background: 'var(--action)',
  color: 'var(--action-on)',
  cursor: 'pointer',
  fontSize: '14px',
};
const bannerStyle: React.CSSProperties = {
  background: 'var(--status-bad-bg)',
  border: '1px solid var(--status-bad-border)',
  padding: '8px 12px',
  borderRadius: '4px',
  color: 'var(--status-bad-fg)',
  fontSize: '13px',
};
