import Link from 'next/link';
import { requireSession, hasAtLeast, getEffectiveRole } from '@/lib/auth';
import { Icon, type IconName } from '@/components/shell/icons';

export const dynamic = 'force-dynamic';

// K11 (D95): thang 3 bậc — minRole nhận LEADER | FOUNDER (SYSTEM là trạng thái, không minRole).
type Card = { href: string; icon: IconName; label: string; description: string; minRole?: 'LEADER' | 'FOUNDER'; systemOnly?: boolean };

const GROUPS: Array<{ title: string; cards: Card[] }> = [
  {
    title: 'Tổ chức',
    cards: [
      { href: '/employees',   icon: 'group',       label: 'Employees',   description: 'Tạo/sửa nhân sự + role + salary' },
      { href: '/departments', icon: 'business',    label: 'Departments', description: 'Bộ phận + role default' },
      { href: '/affiliate-offers', icon: 'handshake', label: 'Affiliate Offers', description: 'Vòng đời offer + ref + gán CID + hoa hồng' },
    ],
  },
  {
    title: 'Quyền & user',
    cards: [
      { href: '/users',       icon: 'admin_panel_settings', label: 'User accounts', description: 'Tài khoản đăng nhập + role', minRole: 'FOUNDER' },
    ],
  },
  {
    title: 'Workflow',
    cards: [
      { href: '/attendance',    icon: 'event_available',          label: 'Attendance',  description: 'Check-in/out + monthly grid' },
      { href: '/payroll',       icon: 'account_balance_wallet',   label: 'Payroll',     description: 'Compute lương + approve + paid' },
      { href: '/kpi',           icon: 'target',                   label: 'KPI & goals', description: 'Performance + manager target' },
      { href: '/gamification',  icon: 'emoji_events',             label: 'Gamification', description: 'XP, level, badge leaderboard' },
    ],
  },
  {
    title: 'Quan sát',
    cards: [
      { href: '/dashboard',  icon: 'donut_small',            label: 'Dashboard',   description: 'Tổng quan + period comparison' },
      { href: '/accounts',   icon: 'badge',                  label: 'Accounts',    description: 'CID + filter + bulk + export' },
      { href: '/alerts',     icon: 'notification_important', label: 'Alerts',      description: 'Engine 9 rule + Ack/Resolve' },
    ],
  },
  {
    title: 'Tích hợp & dữ liệu',
    cards: [
      { href: '/telegram',        icon: 'send',        label: 'Telegram',    description: 'Bot config + test', minRole: 'FOUNDER' },
      { href: '/import',          icon: 'file_upload', label: 'Import JSON',  description: 'Manual import envelope' },
      { href: '/extension-guide', icon: 'extension',   label: 'Extension',    description: 'Hướng dẫn cài Lucky Player' },
    ],
  },
  {
    title: 'Audit & vận hành',
    cards: [
      { href: '/audit-log',  icon: 'description', label: 'Audit log',   description: 'Tracking mọi hành động', systemOnly: true },
      { href: '/api/health', icon: 'favorite',    label: 'Healthcheck', description: 'DB + provider status (JSON)' },
    ],
  },
  {
    title: 'Tài nguyên chung',
    cards: [
      { href: '/settings/mail-resources', icon: 'mail', label: 'Mail Resources', description: 'Gmail + 2FA + label RBAC. Mọi role import được — view cascade upward theo dept.' },
      { href: '/settings/catalog', icon: 'layers', label: 'Catalog · Danh mục', description: 'Danh sách lựa chọn dùng chung: Database (16 mục) · Đơn vị tiền · Chức vụ · Khoản chi', minRole: 'FOUNDER' },
    ],
  },
  {
    title: 'SYSTEM',
    cards: [
      { href: '/settings/debug-playbook', icon: 'science', label: 'Debug Playbook', description: 'Full-flow fix/upgrade/debug mọi panel — KISS scope narrow', systemOnly: true },
    ],
  },
];

export default async function SettingsPage() {
  const session = await requireSession();
  const role = (await getEffectiveRole(session)).wsRole ?? '';

  const canSee = (card: Card) => (!card.systemOnly || session.isSystem) && (!card.minRole || hasAtLeast(role, card.minRole));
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
                <div style={{ color: 'var(--text-secondary)' }}><Icon name={c.icon} size={28} /></div>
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
