'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

type NavItem = { href: string; label: string };
type NavGroup = { key: string; label: string; items: NavItem[]; adminOnly?: boolean };

const GROUPS: NavGroup[] = [
  {
    key: 'ads',
    label: 'Quản lý Ads',
    items: [
      { href: '/dashboard', label: 'Dashboard' },
      { href: '/affiliate', label: 'Affiliate' },
      { href: '/accounts', label: 'Accounts' },
      { href: '/profile-review', label: 'Profile review' },
      { href: '/campaigns/overview', label: 'Campaigns · Overview' },
      { href: '/campaigns', label: 'Campaigns · List' },
      { href: '/commission', label: 'Commission' },
      { href: '/treasury/fund', label: 'Fund · Tổng Quỹ' },
      { href: '/alerts', label: 'Alerts' },
      { href: '/anomalies', label: 'Anomaly detection' },
      { href: '/ai', label: 'AI insights' },
      { href: '/projects', label: 'Projects' },
    ],
  },
  {
    key: 'hr',
    label: 'Nhân sự',
    items: [
      { href: '/employees', label: 'Employees' },
      { href: '/departments', label: 'Departments' },
      { href: '/tasks', label: 'Tasks' },
      { href: '/attendance', label: 'Attendance' },
      { href: '/kpi', label: 'KPI' },
      { href: '/payroll', label: 'Payroll' },
      { href: '/gamification', label: 'Gamification' },
    ],
  },
  {
    key: 'dev',
    label: 'Tools',
    items: [
      { href: '/search', label: 'Search' },
      { href: '/import', label: 'Import JSON' },
      { href: '/extension-guide', label: 'Extension Guide' },
      { href: '/security', label: 'Bảo mật (2FA)' },
    ],
  },
  {
    key: 'admin',
    label: 'Quản trị',
    adminOnly: true,
    items: [
      { href: '/settings', label: 'Settings hub' },
      { href: '/telegram', label: 'Telegram' },
      { href: '/notifications', label: 'Notifications' },
      { href: '/reports', label: 'Scheduled reports' },
      { href: '/api-keys', label: 'API keys' },
      { href: '/webhooks', label: 'Webhooks' },
      { href: '/users', label: 'Users' },
      { href: '/permissions', label: 'Permissions' },
      { href: '/audit-log', label: 'Audit log' },
      { href: '/devices', label: 'Devices' },
      { href: '/backups', label: 'DB backups' },
      { href: '/workspaces', label: 'Workspaces' },
    ],
  },
];

export default function Sidebar({ name, role }: { name: string; role: string }) {
  const pathname = usePathname();
  const [dark, setDark] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAdmin = role === 'OWNER' || role === 'ADMIN';
  const visibleGroups = GROUPS.filter((g) => !g.adminOnly || isAdmin);

  useEffect(() => {
    const savedTheme = localStorage.getItem('lp-theme');
    const isDark = savedTheme === 'dark';
    setDark(isDark);
    document.documentElement.classList.toggle('dark', isDark);
    try { setCollapsed(JSON.parse(localStorage.getItem('lp-sidebar') || '{}')); } catch {}
  }, []);

  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [mobileOpen]);

  function toggleDark() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('lp-theme', next ? 'dark' : 'light');
  }

  function toggleGroup(key: string) {
    const next = { ...collapsed, [key]: !collapsed[key] };
    setCollapsed(next);
    localStorage.setItem('lp-sidebar', JSON.stringify(next));
  }

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login';
  }

  const aside = (
    <>
      <div className="px-5 py-5 flex items-center justify-between">
        <div>
          <div className="font-semibold text-base">Lucky CRM</div>
          <div className="muted text-xs mt-0.5">Google Ads</div>
        </div>
        <button className="lp-mobile-close lp-btn" onClick={() => setMobileOpen(false)} aria-label="Close menu">✕</button>
      </div>
      <nav className="px-2 flex-1 overflow-y-auto">
        {visibleGroups.map((g) => {
          const isCollapsed = !!collapsed[g.key];
          const hasActive = g.items.some((i) => pathname === i.href || pathname.startsWith(i.href + '/'));
          return (
            <div key={g.key} className="mb-2">
              <button
                onClick={() => toggleGroup(g.key)}
                className="w-full flex items-center justify-between px-3 py-1.5"
                style={{ color: 'var(--soft)', fontSize: 10, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', background: 'transparent', border: 0, cursor: 'pointer' }}>
                <span>{g.label}</span>
                <span style={{ fontSize: 9 }}>{isCollapsed ? '▸' : '▾'}</span>
              </button>
              {(!isCollapsed || hasActive) && g.items.map((n) => {
                const active = pathname === n.href || pathname.startsWith(n.href + '/');
                return (
                  <Link key={n.href} href={n.href}
                    className="block px-3 rounded text-sm mb-0.5 lp-nav-link"
                    style={{
                      background: active ? 'var(--surface)' : 'transparent',
                      color: active ? 'var(--ink)' : 'var(--muted)',
                      fontWeight: active ? 600 : 500,
                    }}>
                    {n.label}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
      <div className="px-4 py-4" style={{ borderTop: '1px solid var(--border)' }}>
        <div className="text-xs mb-0.5 font-semibold">{name}</div>
        <div className="text-xs muted mb-2">{role}</div>
        <div className="flex gap-2">
          <button className="lp-btn flex-1" onClick={toggleDark}>{dark ? '☀ Light' : '☾ Dark'}</button>
          <button className="lp-btn flex-1" onClick={logout}>Đăng xuất</button>
        </div>
      </div>
    </>
  );

  return (
    <>
      <button
        className="lp-hamburger lp-btn"
        onClick={() => setMobileOpen(true)}
        aria-label="Open menu"
        style={{ position: 'fixed', top: 10, left: 10, zIndex: 40, height: 36, padding: '0 10px', fontSize: 18 }}
      >☰</button>

      {mobileOpen && <div onClick={() => setMobileOpen(false)} className="lp-backdrop" />}

      <aside className={`lp-sidebar ${mobileOpen ? 'open' : ''}`} style={{ borderRight: '1px solid var(--border)', background: 'var(--bg)' }}>
        {aside}
      </aside>
    </>
  );
}
