import Link from 'next/link';
import { requireSession, hasAtLeast, getEffectiveRole } from '@/lib/auth';

export const dynamic = 'force-dynamic';

type Card = { href: string; icon: string; label: string; description: string; minRole?: 'MANAGER' | 'ADMIN' | 'OWNER'; mastermindOnly?: boolean };

const GROUPS: Array<{ title: string; cards: Card[] }> = [
  {
    title: 'Tổ chức',
    cards: [
      { href: '/employees',   icon: '👥', label: 'Employees',   description: 'Tạo/sửa nhân sự + role + salary' },
      { href: '/departments', icon: '🏢', label: 'Departments', description: 'Bộ phận + role default' },
      { href: '/projects',    icon: '📦', label: 'Projects',    description: 'Nhóm CID/campaign theo project' },
    ],
  },
  {
    title: 'Quyền & user',
    cards: [
      { href: '/users',       icon: '🔑', label: 'User accounts', description: 'Tài khoản đăng nhập + role', minRole: 'ADMIN' },
      { href: '/permissions', icon: '🛡️', label: 'Permission matrix', description: 'Override role per-employee / per-department', minRole: 'ADMIN' },
    ],
  },
  {
    title: 'Workflow',
    cards: [
      { href: '/tasks',         icon: '✓',  label: 'Tasks',       description: 'TODO / IN_PROGRESS / DONE + assign' },
      { href: '/attendance',    icon: '🕐', label: 'Attendance',  description: 'Check-in/out + monthly grid' },
      { href: '/payroll',       icon: '💰', label: 'Payroll',     description: 'Compute lương + approve + paid' },
      { href: '/kpi',           icon: '🎯', label: 'KPI & goals', description: 'Performance + manager target' },
      { href: '/gamification',  icon: '🏆', label: 'Gamification', description: 'XP, level, badge leaderboard' },
    ],
  },
  {
    title: 'Quan sát',
    cards: [
      { href: '/dashboard',  icon: '📊', label: 'Dashboard',   description: 'Tổng quan + period comparison' },
      { href: '/accounts',   icon: '📁', label: 'Accounts',    description: 'CID + filter + bulk + export' },
      { href: '/campaigns',  icon: '📈', label: 'Campaigns',   description: 'Performance per campaign' },
      { href: '/alerts',     icon: '🚨', label: 'Alerts',      description: 'Engine 9 rule + Ack/Resolve' },
      { href: '/ai',         icon: '🤖', label: 'AI insights', description: 'Claude / Gemini analysis' },
    ],
  },
  {
    title: 'Tích hợp & dữ liệu',
    cards: [
      { href: '/telegram',        icon: '✈️', label: 'Telegram',    description: 'Bot config + test', minRole: 'ADMIN' },
      { href: '/import',          icon: '⬆️', label: 'Import JSON',  description: 'Manual import envelope' },
      { href: '/extension-guide', icon: '🧩', label: 'Extension',    description: 'Hướng dẫn cài Lucky Player' },
    ],
  },
  {
    title: 'Audit & vận hành',
    cards: [
      { href: '/audit-log', icon: '📜', label: 'Audit log',   description: 'Tracking mọi hành động', mastermindOnly: true },
      { href: '/api/health', icon: '❤️', label: 'Healthcheck', description: 'DB + provider status (JSON)' },
    ],
  },
  {
    title: 'Tài nguyên chung',
    cards: [
      { href: '/settings/mail-resources', icon: '📧', label: 'Mail Resources', description: 'Gmail + 2FA + label RBAC. Mọi role import được — view cascade upward theo dept.' },
    ],
  },
  {
    title: 'MASTERMIND',
    cards: [
      { href: '/settings/debug-playbook', icon: '🧪', label: 'Debug Playbook', description: 'Full-flow fix/upgrade/debug mọi panel — KISS scope narrow', mastermindOnly: true },
    ],
  },
];

export default async function SettingsPage() {
  const session = await requireSession();
  const role = (await getEffectiveRole(session)).wsRole ?? '';

  const canSee = (card: Card) => (!card.mastermindOnly || session.isMastermind) && (!card.minRole || hasAtLeast(role, card.minRole));
  const visibleGroups = GROUPS.map((g) => ({ ...g, cards: g.cards.filter(canSee) })).filter((g) => g.cards.length > 0);

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Settings</h1>
      <p className="muted text-sm mb-6">Trung tâm cấu hình Lucky CRM. Hiện {visibleGroups.reduce((s, g) => s + g.cards.length, 0)} mục cho role <strong>{role}</strong>.</p>

      {visibleGroups.map((g) => (
        <section key={g.title} className="mb-8">
          <h2 className="text-sm font-semibold uppercase tracking-wider muted mb-3">{g.title}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {g.cards.map((c) => (
              <Link key={c.href} href={c.href} className="card p-5 hover:opacity-95 flex items-start gap-4">
                <div style={{ fontSize: 32, lineHeight: 1 }}>{c.icon}</div>
                <div>
                  <div className="font-semibold">{c.label}</div>
                  <div className="text-xs muted mt-1">{c.description}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
