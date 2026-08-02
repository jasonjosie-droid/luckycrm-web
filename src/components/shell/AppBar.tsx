'use client';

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
  session: { name: string; role: string; isMastermind?: boolean };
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
        {session.isMastermind && <ViewModeSwitcher mode={viewMode ?? 'all'} />}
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
        <button type="button" title={session.name} className="gag-avatar" onClick={logout}>{initial}</button>
      </div>
    </header>
  );
}
