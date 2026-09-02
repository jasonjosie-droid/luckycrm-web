'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Icon } from './icons';
import NotificationBell from '@/components/NotificationBell';
import LiveIndicator from '@/components/LiveIndicator';
import CommandPalette from '@/components/CommandPalette';
import WorkspaceSwitcher from '@/components/WorkspaceSwitcher';
import CurrencyToggle from '@/components/CurrencyToggle';
import ViewModeSwitcher from './ViewModeSwitcher';

export default function AppBar({
  session,
  workspace,
  viewMode,
  onMenuClick,
}: {
  session: { name: string; role: string; isSystem?: boolean };
  workspace: { id: number; name: string } | null;
  viewMode?: string;
  onMenuClick: () => void;
}) {
  const initial = session.name.trim().charAt(0).toUpperCase() || 'U';
  // L3 fix (2026-08-03): avatar click used to logout instantly (no confirm) —
  // easy to hit accidentally + mid-form data loss. Now opens a menu with
  // Profile / Settings / Logout. Standard pattern (Google/Notion/Linear).
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  return (
    <header className="gag-appbar">
      <button type="button" className="gag-menu-btn" onClick={onMenuClick} title="Thu gọn / mở rộng (Ctrl+B)">
        <Icon name="menu" size={20} />
      </button>
      <div className="gag-brand">
        <div className="gag-brand-logo">L</div>
        <div className="gag-brand-text"><b>Lucky CRM</b></div>
      </div>
      <div className="gag-appbar-mid">
        <WorkspaceSwitcher activeId={workspace?.id ?? null} activeName={workspace?.name ?? null} />
        {session.isSystem && <ViewModeSwitcher mode={viewMode ?? 'all'} />}
        <CommandPalette />
      </div>
      <div className="gag-appbar-actions">
        <CurrencyToggle />
        <LiveIndicator />
        <Link href="/help/money" title="Trợ giúp" className="gag-appbar-btn">
          <Icon name="help" size={20} />
        </Link>
        <NotificationBell />
        <div style={{ position: 'relative' }}>
          <button
            type="button"
            title={session.name}
            className="gag-avatar"
            onClick={() => setMenuOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`Account menu for ${session.name}`}
          >
            {initial}
          </button>
          {menuOpen && (
            <>
              <div onClick={() => setMenuOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 50 }} />
              <div className="card" role="menu" aria-label="Account menu" style={{ position: 'absolute', right: 0, top: 'calc(100% + 6px)', width: 200, zIndex: 51, boxShadow: 'var(--shadow-panel)' }}>
                <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-decorative)' }}>
                  <div style={{ fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{session.name}</div>
                  <div className="muted text-xs">{session.role}</div>
                </div>
                <Link href="/settings" role="menuitem" onClick={() => setMenuOpen(false)}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', color: 'var(--ink)', textDecoration: 'none', fontSize: 13 }}>
                  <Icon name="settings" size={16} /> Settings
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setMenuOpen(false); logout(); }}
                  style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', padding: '10px 14px', border: 0, background: 'transparent', color: 'var(--ink)', cursor: 'pointer', fontSize: 13, borderTop: '1px solid var(--border-decorative)' }}
                >
                  <Icon name="power_settings_new" size={16} /> Đăng xuất
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
