'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { relTime } from '@/lib/format';
import { Icon, type IconName } from '@/components/shell/icons';

type Notif = {
  id: number; kind: string; severity: string; title: string; body: string | null;
  link: string | null; refType: string | null; refId: string | null;
  isRead: boolean; emailSent: boolean; createdAt: string | Date;
};

const SEV_COLORS: Record<string, { bg: string; fg: string }> = {
  INFO:   { bg: 'var(--surface-raised)', fg: 'var(--text-secondary)' },
  WATCH:  { bg: 'var(--status-warn-bg)', fg: 'var(--status-warn-fg)' },
  ACTION: { bg: 'var(--status-bad-bg)', fg: 'var(--badge-bad-bg)' },
  URGENT: { bg: 'var(--status-bad-bg)', fg: 'var(--status-bad-fg)' },
};

const KIND_ICONS: Record<string, IconName> = { ALERT: 'notification_important', MENTION: 'chat', REPORT: 'insights', SYSTEM: 'info' };

export default function NotificationsClient({ initial, email, emailNotifications }: { initial: Notif[]; email: string; emailNotifications: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState<'all' | 'unread'>('unread');
  const [optIn, setOptIn] = useState(emailNotifications);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);

  const filtered = filter === 'unread' ? items.filter((n) => !n.isRead) : items;
  const unreadCount = items.filter((n) => !n.isRead).length;

  async function markRead(id: number) {
    const res = await fetch(`/api/notifications/${id}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isRead: true }),
    });
    if (res.ok) setItems(items.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  }

  async function markAllRead() {
    setBusy(true);
    const res = await fetch('/api/notifications/mark-all-read', { method: 'POST' });
    setBusy(false);
    if (res.ok) setItems(items.map((n) => ({ ...n, isRead: true })));
  }

  async function del(id: number) {
    const res = await fetch(`/api/notifications/${id}`, { method: 'DELETE' });
    if (res.ok) setItems(items.filter((n) => n.id !== id));
  }

  async function sendTest() {
    setBusy(true);
    const res = await fetch('/api/notifications/test', { method: 'POST' });
    setBusy(false);
    const j = await res.json();
    setMsg({ text: res.ok ? 'Đã gửi test notification — refresh để xem' : (j.error || 'Lỗi'), ok: res.ok });
    if (res.ok) setTimeout(() => router.refresh(), 800);
  }

  async function toggleEmailOptIn() {
    setBusy(true);
    const res = await fetch('/api/account/email-pref', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emailNotifications: !optIn }),
    });
    setBusy(false);
    if (res.ok) { setOptIn(!optIn); setMsg({ text: 'Đã lưu', ok: true }); }
  }

  return (
    <>
      <div className="card p-4 mb-4 flex items-center gap-2 flex-wrap">
        <button className="lp-btn" style={{ background: filter === 'unread' ? 'var(--ink)' : 'var(--surface-panel)', color: filter === 'unread' ? 'var(--surface-panel)' : 'var(--ink)' }} onClick={() => setFilter('unread')}>
          Chưa đọc ({unreadCount})
        </button>
        <button className="lp-btn" style={{ background: filter === 'all' ? 'var(--ink)' : 'var(--surface-panel)', color: filter === 'all' ? 'var(--surface-panel)' : 'var(--ink)' }} onClick={() => setFilter('all')}>
          Tất cả ({items.length})
        </button>
        <div className="flex-1" />
        <button className="lp-btn" onClick={markAllRead} disabled={busy || unreadCount === 0}>Mark all read</button>
        <button className="lp-btn" onClick={sendTest} disabled={busy}>Send test</button>
        {msg && <span className="text-xs" style={{ color: msg.ok ? 'var(--badge-good-bg)' : 'var(--badge-bad-bg)' }}>{msg.text}</span>}
      </div>

      <div className="card p-4 mb-4 flex items-center gap-3 flex-wrap text-sm">
        <input type="checkbox" className="lp-checkbox" checked={optIn} onChange={toggleEmailOptIn} disabled={busy} id="emailOptIn" />
        <label htmlFor="emailOptIn">Nhận email cho cảnh báo cần xử lý và khẩn cấp</label>
        <span className="muted text-xs">→ {email || '(chưa có email)'}</span>
      </div>

      {filtered.length === 0 && (
        <div className="card p-8 text-center muted">{filter === 'unread' ? 'Không có notification chưa đọc' : 'Chưa có notification'}</div>
      )}

      <div className="space-y-2">
        {filtered.map((n) => {
          const c = SEV_COLORS[n.severity] || SEV_COLORS.INFO;
          return (
            <div key={n.id} className="card p-4 flex items-start gap-3" style={n.isRead ? { opacity: 0.6 } : { borderColor: c.fg }}>
              <div style={{ lineHeight: 1, display: 'inline-flex' }}>{KIND_ICONS[n.kind] ? <Icon name={KIND_ICONS[n.kind]} size={22} /> : <span>•</span>}</div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-strong" style={{ background: c.bg, color: c.fg }}>{n.severity}</span>
                  <span className="font-mono text-xs muted">{n.kind}</span>
                  {n.emailSent && <span className="text-xs muted inline-flex"><Icon name="mail" size={11} /></span>}
                  <span className="text-xs muted ml-auto">{relTime(n.createdAt)}</span>
                </div>
                <div className="font-medium">{n.title}</div>
                {n.body && <div className="text-sm muted mt-1">{n.body}</div>}
                <div className="flex gap-2 mt-2">
                  {n.link && <a href={n.link} className="text-xs hover:underline" style={{ color: c.fg }}>Mở →</a>}
                  {!n.isRead && <button className="text-xs muted hover:underline" onClick={() => markRead(n.id)}>Đánh dấu đã đọc</button>}
                  <button className="text-xs muted hover:underline" onClick={() => del(n.id)} style={{ color: 'var(--data-neg)' }}>Xoá</button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
