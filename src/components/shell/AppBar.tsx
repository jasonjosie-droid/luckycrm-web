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
  const [dark, setDark] = useState(false);
  useEffect(() => {
    // Sync with existing lp-theme (backward compat với Sidebar cũ)
    const saved = localStorage.getItem('lp-theme');
    const isDark = saved === 'dark';
    setDark(isDark);
    document.documentElement.classList.toggle('dark', isDark);
  }, []);
  function toggleTheme() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('lp-theme', next ? 'dark' : 'light');
  }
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
        <button type="button" title="Trợ giúp" className="gag-appbar-btn">
          <Icon name="help" size={20} />
        </button>
        <NotificationBell />
        <button type="button" title={dark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'} className="gag-appbar-btn" onClick={toggleTheme}>
          <Icon name={dark ? 'sun' : 'moon'} size={20} />
        </button>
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
              <div className="card" role="menu" aria-label="Account menu" style={{ position: 'absolute', right: 0, top: 'calc(100% + 6px)', width: 200, zIndex: 51, boxShadow: '0 8px 24px rgba(0,0,0,.1)' }}>
                <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{session.name}</div>
                  <div className="muted text-xs">{session.role}</div>
                </div>
                <Link href="/settings" role="menuitem" onClick={() => setMenuOpen(false)}
                  style={{ display: 'block', padding: '10px 14px', color: 'var(--ink)', textDecoration: 'none', fontSize: 13 }}>
                  ⚙ Settings
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => { setMenuOpen(false); logout(); }}
                  style={{ width: '100%', textAlign: 'left', padding: '10px 14px', border: 0, background: 'transparent', color: 'var(--ink)', cursor: 'pointer', fontSize: 13, borderTop: '1px solid var(--border)' }}
                >
                  ⏻ Đăng xuất
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
