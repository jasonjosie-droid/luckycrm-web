// IA v2 (2026-08-12 · N2a) — nav v4: 7 section · 43 item · English (D11).
// Source of truth: plans/20260811-ia-brainstorm/PLAN.md §3 (BẢN CHUẨN).
// 2-tier layout (RailNav + DrawerNav) GIỮ NGUYÊN — luật 15 chỉ đổi data.
// Gates giữ y nguyên bộ đang có (§3 khối "GATE NAV" · luật 16 · O-20 chưa chốt).
// KT K2a (2026-08-14 · D49): +Alerts trong Overview → 43 item.
// KT K2b (2026-08-14 · D64): đổi tên item Operations sang /affiliate-offers.
//   RailNav click section = router.push(items[0].href) ⇒ Operations click đã tới
//   /affiliate-offers. /operations page.tsx = redirect fallback cho deep-link ngoài.

import type { IconName } from './icons';
import { GATED_HREFS } from '@/lib/features';

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  badge?: 'NEW' | 'dot';
  systemOnly?: boolean;  // filtered out unless isSystem (respects elevation)
  leaderOnly?: boolean;  // SYSTEM/FOUNDER/LEADER (+ legacy OWNER/ADMIN/MANAGER) only
};

export type NavSection = {
  key: string;
  icon: IconName;
  label: string;
  items: NavItem[];
  adminOnly?: boolean;    // SYSTEM + OWNER + ADMIN only
};

// 7 section · 43 item = 2+3+6+4+4+6+18. Đếm KHÔNG bao gồm Leaderboard (nested
// tab của /employees — N3) và Permission Console (backlog D20 — chưa bật).
export const SECTIONS: NavSection[] = [
  {
    key: 'overview', icon: 'view_apps', label: 'Overview',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: 'donut_small' },
      { href: '/alerts', label: 'Alerts', icon: 'notification_important' },
    ],
  },
  {
    key: 'operations', icon: 'business_chip', label: 'Operations',
    items: [
      { href: '/affiliate-offers', label: 'Affiliate Offers', icon: 'handshake' },
      { href: '/commission', label: 'Commissions', icon: 'receipt_long' },
      { href: '/settings/mail-resources', label: 'Mail Resources', icon: 'mail' },
    ],
  },
  {
    key: 'tools', icon: 'terminal', label: 'Tools',
    items: [
      { href: '/ads-scanner', label: 'Ads Scanner', icon: 'radar' },
      { href: '/traffic-analysis', label: 'Traffic Analysis', icon: 'trending_up' },
      { href: '/affiliate-programs', label: 'Affiliate Programs', icon: 'link' },
      { href: '/spy-hub', label: 'SpyHub', icon: 'visibility' },
      { href: '/campaigns/bulk-generator', label: 'Bulk Campaign', icon: 'layers' },
      { href: '/settings/discovery-schedule', label: 'Discovery Schedule', icon: 'schedule' },
    ],
  },
  {
    key: 'ads', icon: 'campaign', label: 'Ads',
    items: [
      { href: '/accounts', label: 'Accounts', icon: 'badge' },
      { href: '/cid-risk', label: 'CID Risk', icon: 'shield' },
      { href: '/profile-review', label: 'Profile Review', icon: 'how_to_reg' },
      { href: '/import', label: 'Import JSON', icon: 'file_upload' },
    ],
  },
  {
    key: 'finance', icon: 'finance_mode', label: 'Finance',
    items: [
      { href: '/analytics-hub', label: 'Analytics Hub', icon: 'bar_chart_4_bars', leaderOnly: true },
      { href: '/treasury/fund', label: 'Fund', icon: 'garage_money', leaderOnly: true },
      { href: '/revenue-expense', label: 'Revenue & Expense', icon: 'checkbook', leaderOnly: true },
      { href: '/reports', label: 'Scheduled Reports', icon: 'assessment', leaderOnly: true },
    ],
  },
  {
    key: 'management', icon: 'diversity_2', label: 'Management',
    items: [
      { href: '/employees', label: 'Employees', icon: 'group' },
      { href: '/kpi', label: 'KPI', icon: 'target' },
      { href: '/attendance', label: 'Attendance', icon: 'event_available' },
      { href: '/payroll', label: 'Payroll', icon: 'account_balance_wallet', leaderOnly: true },
      { href: '/gamification', label: 'Gamification', icon: 'emoji_events' },
      { href: '/departments', label: 'Departments', icon: 'account_tree', leaderOnly: true },
    ],
  },
  {
    key: 'system', icon: 'api', label: 'System',
    adminOnly: true,
    items: [
      // 10 item demo có route thật (thứ tự demo R2)
      { href: '/users', label: 'Users', icon: 'admin_panel_settings' },
      { href: '/workspaces', label: 'Workspaces', icon: 'workspaces' },
      { href: '/settings/feature-access', label: 'Feature Access', icon: 'star', systemOnly: true },
      { href: '/audit-log', label: 'Audit Log', icon: 'description', systemOnly: true },
      { href: '/api-keys', label: 'API Keys', icon: 'key' },
      { href: '/webhooks', label: 'Webhooks', icon: 'webhook' },
      { href: '/backups', label: 'Backups', icon: 'backup', systemOnly: true },
      { href: '/notifications', label: 'Notifications', icon: 'notifications' },
      { href: '/settings', label: 'Settings', icon: 'settings' },
      { href: '/extension-guide', label: 'Extension Guide', icon: 'extension' },
      // 8 item nối tiếp
      { href: '/telegram', label: 'Telegram', icon: 'send' },
      { href: '/settings/crawler-tokens', label: 'Crawler Tokens', icon: 'vpn_key' },
      { href: '/security', label: 'Security', icon: 'lock' },
      { href: '/devices', label: 'Devices', icon: 'devices', systemOnly: true },
      { href: '/settings/founder-powers', label: 'Founder Powers', icon: 'admin_panel_settings', systemOnly: true },
      { href: '/settings/pandora', label: 'Pandora', icon: 'inventory_2', systemOnly: true },
      { href: '/settings/debug-playbook', label: 'Debug Playbook', icon: 'bug_report', systemOnly: true },
      { href: '/help/money', label: 'Money Guide', icon: 'help' },
    ],
  },
];

// Role gate: SYSTEM/FOUNDER/LEADER (or legacy OWNER/ADMIN/MANAGER during migration).
// systemOnly items are filtered out unless isSystem (respects elevation).
// Gated feature hrefs (GATED_HREFS) are hidden unless the workspace was granted them
// (grantedHrefs) or the session is the system identity. isSystem shortcut ensures a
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
