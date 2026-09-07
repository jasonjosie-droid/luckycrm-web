'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@/components/shell/icons';
import Link from 'next/link';
import { useEventStream } from './useEventStream';

type Notif = { id: number; severity: string; title: string; body: string | null; link: string | null; createdAt: string };

// K5b V8 · severity colors → semantic Tier 2 CSS vars (Lối B MIXED tier 1 · OUR tokens).
// INFO=secondary text · WATCH=warn-fg · ACTION=data-neg · URGENT=status-bad-fg (deeper red).
const SEV_COLORS: Record<string, string> = {
  INFO:   'var(--text-secondary)',
  WATCH:  'var(--status-warn-fg)',
  ACTION: 'var(--data-neg)',
  URGENT: 'var(--status-bad-fg)',
};

export default function NotificationBell() {
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notif[]>([]);
  const [pulse, setPulse] = useState(false);

  async function refresh() {
    try {
      const res = await fetch('/api/notifications?unread=1');
      if (!res.ok) return;
      const j = await res.json();
      setUnread(j.unreadCount || 0);
      setItems(j.items?.slice(0, 8) || []);
    } catch {}
  }

  useEffect(() => { refresh(); }, []);

  useEventStream((e) => {
    if (e.type === 'notification') {
      refresh();
      setPulse(true);
      setTimeout(() => setPulse(false), 800);
    }
  });

  async function markRead(id: number) {
    await fetch(`/api/notifications/${id}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isRead: true }),
    });
    refresh();
  }

  return (
    <div style={{ position: 'relative' }}>
      {/* K-DASH-V2-SHELL · D371 spec §app-bar §3 · 36×36 pill button. */}
      <button
        onClick={() => setOpen(!open)}
        aria-label="Notifications"
        className="dv2-notif-btn"
        style={{
          width: 36, height: 36, borderRadius: 999,
          display: 'grid', placeItems: 'center',
          color: 'var(--dv2-fg-mute)', background: 'var(--dv2-surface)',
          border: '1px solid var(--dv2-border)', cursor: 'pointer',
          position: 'relative',
          transform: pulse ? 'scale(1.15)' : 'scale(1)',
          transition: 'transform 200ms ease, border 0.15s, color 0.15s, box-shadow 0.15s',
        }}
      >
        <Icon name="notifications" size={19} />
        {unread > 0 && (
          <span style={{
            position: 'absolute', top: -3, right: -3,
            background: 'var(--dv2-badge-bg)', color: 'var(--dv2-badge-fg)',
            fontSize: 9, fontWeight: 700,
            borderRadius: 999, minWidth: 16, height: 16, padding: '0 3px',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            border: '2px solid var(--dv2-badge-border)',
            boxShadow: 'var(--dv2-shadow-badge)',
          }}>
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 50 }} />
          <div className="card" style={{ position: 'absolute', right: 0, top: 'calc(100% + 6px)', width: 'min(360px, calc(100vw - 20px))', zIndex: 51, boxShadow: 'var(--shadow-panel)', maxHeight: 480, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border-decorative)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="font-semibold text-sm">Notifications {unread > 0 && <span className="muted">({unread} chưa đọc)</span>}</div>
              <div className="flex items-center gap-3">
                {/* IA v2 · N2b (2026-08-12) · D16 — bell là entry-point tới Alerts v2
                    (item /alerts đã rời nav). Alerts v2 do luồng riêng dựng; đây chỉ
                    wire 1 link để /alerts không còn mồ côi. */}
                <Link href="/alerts" onClick={() => setOpen(false)} className="text-xs hover:underline muted">Alerts →</Link>
                <Link href="/notifications" onClick={() => setOpen(false)} className="text-xs hover:underline muted">Xem tất cả →</Link>
              </div>
            </div>
            <div style={{ overflowY: 'auto', flex: 1 }}>
              {items.length === 0 ? (
                <div style={{ padding: 32, textAlign: 'center' }} className="muted text-sm">Không có notification chưa đọc</div>
              ) : items.map((n) => (
                <div key={n.id} style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-decorative)' }}>
                  <div className="flex items-start gap-2">
                    <div style={{ width: 6, height: 6, borderRadius: 999, background: SEV_COLORS[n.severity] || 'var(--text-secondary)', flexShrink: 0, marginTop: 7 }} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.title}</div>
                      {n.body && <div className="text-xs muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as const }}>{n.body}</div>}
                      <div className="flex gap-2 mt-1">
                        {n.link && <Link href={n.link} onClick={() => { markRead(n.id); setOpen(false); }} className="text-xs hover:underline" style={{ color: SEV_COLORS[n.severity] || 'var(--text-secondary)' }}>Mở</Link>}
                        <button className="text-xs muted hover:underline" onClick={() => markRead(n.id)}>Đã đọc</button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
