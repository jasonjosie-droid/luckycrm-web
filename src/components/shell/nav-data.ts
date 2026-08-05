// GAG shell navigation data — 8 section × 40+ items (LKCRM + P7-P10 shipped 2026-08-01).
// Role gate FIX: adminOnly includes SYSTEM (was excluded — critical bug).

import type { IconName } from './icons';
import { GATED_HREFS } from '@/lib/features';

export type NavItem = {
  href: string;
  label: string;
  badge?: 'NEW' | 'dot';
  systemOnly?: boolean;  // P-D: hidden from everyone but the system identity
  leaderOnly?: boolean;  // Analytics Hub Phase A · SYSTEM/FOUNDER/LEADER (+ legacy OWNER/ADMIN/MANAGER) only.
};

export type NavSection = {
  key: string;
  icon: IconName;
  label: string;
  items: NavItem[];
  adminOnly?: boolean;    // SYSTEM + OWNER + ADMIN only
};

export const SECTIONS: NavSection[] = [
  {
    key: 'overview', icon: 'dashboard', label: 'Overview',
    items: [
      { href: '/dashboard', label: 'Dashboard' },
      { href: '/analytics-hub', label: 'Analytics Hub', badge: 'NEW', leaderOnly: true },
      { href: '/ai', label: 'AI insights' },
      { href: '/alerts', label: 'Alerts', badge: 'dot' },
      { href: '/anomalies', label: 'Anomaly detection' },
    ],
  },
  {
    key: 'campaigns', icon: 'campaign', label: 'Campaigns',
    items: [
      { href: '/campaigns/overview', label: 'Overview' },
      { href: '/campaigns', label: 'Campaigns list' },
      { href: '/campaigns/bulk-generator', label: 'Bulk generator', badge: 'NEW' },
      { href: '/strategy-matrix', label: 'Strategy Matrix', badge: 'NEW', leaderOnly: true },
      { href: '/projects', label: 'Projects' },
    ],
  },
  {
    key: 'metaspy', icon: 'search', label: 'MetaSpy',
    items: [
      { href: '/ads-scanner', label: 'Ads Scanner', badge: 'NEW' },
      { href: '/traffic-analysis', label: 'Traffic Analysis', badge: 'NEW' },
      { href: '/affiliate-programs', label: 'Affiliate Programs', badge: 'NEW' },
      { href: '/spy-hub', label: 'SpyHub', badge: 'NEW' },
    ],
  },
  {
    key: 'affiliate', icon: 'handshake', label: 'Affiliate',
    items: [
      { href: '/affiliate', label: 'Affiliate dashboard' },
      { href: '/commission', label: 'Commission' },
      { href: '/settings/discovery-schedule', label: 'Discovery schedule', badge: 'NEW' },
    ],
  },
  {
    key: 'accounts', icon: 'account', label: 'Accounts',
    items: [
      { href: '/accounts', label: 'Accounts' },
      { href: '/cid-risk', label: 'CID Risk', badge: 'NEW' },
      { href: '/profile-review', label: 'Profile review' },
    ],
  },
  {
    key: 'hr', icon: 'groups', label: 'HR & operations',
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
    key: 'finance', icon: 'savings', label: 'Finance',
    items: [
      { href: '/treasury/fund', label: 'Fund · Tổng Quỹ' },
      { href: '/treasury', label: 'Treasury' },
      { href: '/reports', label: 'Scheduled reports' },
    ],
  },
  {
    key: 'tools', icon: 'construction', label: 'Tools',
    items: [
      { href: '/search', label: 'Search' },
      { href: '/import', label: 'Import JSON' },
      { href: '/extension-guide', label: 'Extension guide' },
      { href: '/tools/currency', label: 'Currency (Wise)', badge: 'NEW' },
      { href: '/tools/duns', label: 'DUNS lookup', badge: 'NEW' },
      { href: '/settings/storage', label: 'Storage manager', badge: 'NEW' },
    ],
  },
  {
    key: 'admin', icon: 'settings', label: 'Admin',
    adminOnly: true,
    items: [
      { href: '/settings', label: 'Settings hub' },
      { href: '/telegram', label: 'Telegram' },
      { href: '/notifications', label: 'Notifications' },
      { href: '/api-keys', label: 'API keys' },
      { href: '/webhooks', label: 'Webhooks' },
      { href: '/settings/crawler-tokens', label: 'Crawler tokens', badge: 'NEW' },
      { href: '/settings/proxy-pool', label: 'Proxy pool', badge: 'NEW' },
      { href: '/security', label: 'Security (2FA)' },
      { href: '/users', label: 'Users' },
      { href: '/audit-log', label: 'Audit log', systemOnly: true },
      { href: '/devices', label: 'Devices', systemOnly: true },
      { href: '/backups', label: 'DB backups', systemOnly: true },
      { href: '/settings/feature-access', label: 'Feature access', systemOnly: true },
      { href: '/settings/founder-powers', label: 'Founder powers', systemOnly: true },
      { href: '/settings/pandora', label: 'Pandora', systemOnly: true },
      { href: '/workspaces', label: 'Workspaces' },
    ],
  },
];

// Role gate: SYSTEM/FOUNDER/LEADER (or legacy OWNER/ADMIN/MANAGER during migration).
// P-D: systemOnly items are filtered out unless isSystem (respects elevation).
// Gated feature hrefs (GATED_HREFS) are hidden unless the workspace was granted them
// (grantedHrefs) or the session is the system identity. grantedHrefs already includes
// every gated href when isSystem, but we also keep the isSystem shortcut so a
// missing/empty grant list never hides a route from the system identity.
export function visibleSectionsForRole(role: string, isSystem = false, grantedHrefs: string[] = []): NavSection[] {
  const isLeaderOrAbove = role === 'SYSTEM' || role === 'FOUNDER' || role === 'LEADER'
    || role === 'OWNER' || role === 'ADMIN' || role === 'MANAGER';
  const isAdmin = isLeaderOrAbove;
  const granted = new Set(grantedHrefs);
  const gated = new Set(GATED_HREFS);
  return SECTIONS
    .filter((s) => !s.adminOnly || isAdmin)
    .map((s) => ({
      ...s,
      items: s.items.filter((it) => {
        if (it.systemOnly && !isSystem) return false;
        if (it.leaderOnly && !isLeaderOrAbove) return false;
        if (gated.has(it.href) && !isSystem && !granted.has(it.href)) return false;
        return true;
      }),
    }))
    .filter((s) => s.items.length > 0);
}

// Detect section theo pathname prefix (deepest match wins).
export function sectionForPathname(pathname: string): string {
  let best: { key: string; len: number } | null = null;
  for (const sec of SECTIONS) {
    for (const it of sec.items) {
      if (pathname === it.href || pathname.startsWith(it.href + '/')) {
        if (!best || it.href.length > best.len) best = { key: sec.key, len: it.href.length };
      }
    }
  }
  return best?.key || 'overview';
}
