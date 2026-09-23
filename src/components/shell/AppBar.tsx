'use client';

// K-DASH-V2-SHELL · D371 spec §app-bar restructure.
// - 52px sticky top (was 48px legacy · updated in globals.css .gag-appbar).
// - Left slot 276px = 76px menu-btn slot + 200px brand slot (aligns with rail/drawer widths beneath).
// - Center wrapper flex:1 with workspace pill + optional ViewModeSwitcher (system) + CommandPalette trigger.
// - Right cluster margin-left:auto gap:6 with CurrencyToggle → LiveIndicator → 1px divider → Help → NotificationBell → avatar.
// - Brand text: gradient text-clip animation (v2brand keyframe · defined in globals.css :root as --dv2-brand-grad-appbar).
//   Raw hex 3-site EXCEPTION site 1 of 3 · declared once in globals.css :root per theme-guard v4.
// - Avatar: purple gradient (site 2 of 3 · var(--dv2-avatar-grad)) with hover lift.
// - Help link (/help/money) kept as LKCRM extension; sits before NotificationBell per legacy.
// - Menu popover functionality preserved: Escape close, workspace/settings/logout links.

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
  session: { name: string; role: string; isElevated?: boolean };
  workspace: { id: number; name: string } | null;
  viewMode?: string;
  onMenuClick: () => void;
}) {
  const initial = session.name.trim().charAt(0).toUpperCase() || 'U';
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
      {/* Left slot · 276px = 76px menu-btn + 200px brand · aligns with rail+drawer beneath */}
      <div style={{ width: 276, flexShrink: 0, display: 'flex', alignItems: 'center',  }}>
        <div style={{ width: 76, display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
          <button
            type="button"
            className="gag-menu-btn dv2-menu-btn"
            onClick={onMenuClick}
            title="Thu gọn / mở rộng (Ctrl+B)"
            style={{ width: 36, height: 36, borderRadius: 8, display: 'grid', placeItems: 'center', color: 'var(--dv2-fg-mute)', background: 'none', border: 0, cursor: 'pointer', transition: 'background 0.15s, color 0.15s' }}
          >
            <Icon name="menu" size={22} />
          </button>
        </div>
        <div style={{ width: 200, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
          {/* EXCEPTION site 1 of 3 · var(--dv2-brand-grad-appbar) declared in globals.css. */}
          <span
            style={{
              fontSize: 17,
              fontWeight: 750,
              letterSpacing: '-0.01em',
              background: 'var(--dv2-brand-grad-appbar)',
              backgroundSize: '300% 100%',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              animation: 'v2brand 5s cubic-bezier(0.4,0,0.2,1) infinite',
            }}
          >
            Lucky CRM
          </span>
        </div>
      </div>

      {/* Center · flex:1 · workspace + optional ViewMode + CommandPalette */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <WorkspaceSwitcher activeId={workspace?.id ?? null} activeName={workspace?.name ?? null} activeRole={session.role} />
        {session.isElevated && <ViewModeSwitcher mode={viewMode ?? 'all'} />}
        <CommandPalette />
      </div>

      {/* Right cluster · gap:6 · CurrencyToggle → Live → divider → Help → Notif → Avatar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
        <CurrencyToggle />
        <LiveIndicator />
        <span style={{ width: 1, height: 20, background: 'var(--dv2-divider)', margin: '0 4px' }} />
        <Link
          href="/help/money"
          title="Trợ giúp"
          className="dv2-chrome-btn"
          style={{
            width: 36, height: 36, borderRadius: 999,
            display: 'grid', placeItems: 'center',
            color: 'var(--dv2-fg-mute)', background: 'var(--dv2-surface)',
            border: '1px solid var(--dv2-border)',
            transition: 'border 0.15s, color 0.15s, box-shadow 0.15s',
            textDecoration: 'none',
          }}
        >
          <Icon name="help" size={19} />
        </Link>
        <NotificationBell />
        <div style={{ position: 'relative' }}>
          {/* EXCEPTION site 2 of 3 · var(--dv2-avatar-grad) declared in globals.css. */}
          <button
            type="button"
            title={session.name}
            className="gag-avatar dv2-avatar"
            onClick={() => setMenuOpen((v) => !v)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`Account menu for ${session.name}`}
            style={{
              width: 32, height: 32, borderRadius: '50%',
              background: 'var(--dv2-avatar-grad)',
              color: 'var(--dv2-fg-inverse)', display: 'grid', placeItems: 'center',
              fontWeight: 600, fontSize: 13, marginLeft: 4, border: 0, cursor: 'pointer',
              boxShadow: 'var(--dv2-shadow-avatar)',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease',
            }}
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
