import Link from 'next/link';
import { requireSession, hasAtLeast, getEffectiveRole } from '@/lib/auth';
import { Icon, type IconName } from '@/components/shell/icons';

export const dynamic = 'force-dynamic';

// K11 (D95): thang 3 bậc — minRole nhận LEADER | FOUNDER (SYSTEM là trạng thái, không minRole).
type Card = { href: string; icon: IconName; label: string; description: string; minRole?: 'LEADER' | 'FOUNDER'; elevatedOnly?: boolean };

const GROUPS: Array<{ title: string; cards: Card[] }> = [
  {
    title: 'Tổ chức',
    cards: [
      { href: '/employees',   icon: 'group',       label: 'Employees',   description: 'Quản lý hồ sơ, vai trò và lương nhân sự.' },
      { href: '/departments', icon: 'business',    label: 'Departments', description: 'Bộ phận và vai trò mặc định.' },
      { href: '/affiliate-offers', icon: 'handshake', label: 'Affiliate Offers', description: 'Trục dự án của toàn bộ offer.' },
    ],
  },
  {
    title: 'Quyền & user',
    cards: [
      { href: '/users',       icon: 'admin_panel_settings', label: 'User accounts', description: 'Tài khoản đăng nhập và vai trò.', minRole: 'FOUNDER' },
    ],
  },
  {
    title: 'Workflow',
    cards: [
      { href: '/attendance',    icon: 'event_available',          label: 'Attendance',  description: 'Chấm công và lịch tháng.' },
      { href: '/payroll',       icon: 'account_balance_wallet',   label: 'Payroll',     description: 'Tính lương và ghi nhận đã trả.' },
      { href: '/kpi',           icon: 'target',                   label: 'KPI & goals', description: 'Chỉ tiêu hiệu suất theo quý.' },
      { href: '/gamification',  icon: 'emoji_events',             label: 'Gamification', description: 'Bảng xếp hạng XP và huy hiệu.' },
    ],
  },
  {
    title: 'Quan sát',
    cards: [
      { href: '/dashboard',  icon: 'donut_small',            label: 'Dashboard',   description: 'Tổng quan và so sánh theo kỳ.' },
      { href: '/accounts',   icon: 'badge',                  label: 'Accounts',    description: 'Quản lý CID và xuất báo cáo.' },
      { href: '/alerts',     icon: 'notification_important', label: 'Alerts',      description: 'Cảnh báo cần xử lý.' },
    ],
  },
  {
    title: 'Tích hợp & dữ liệu',
    cards: [
      { href: '/telegram',        icon: 'send',        label: 'Telegram',    description: 'Cấu hình bot Telegram.', minRole: 'FOUNDER' },
      { href: '/import',          icon: 'file_upload', label: 'Import JSON',  description: 'Dán dữ liệu để nhập thủ công.' },
      { href: '/extension-guide', icon: 'extension',   label: 'Extension',    description: 'Hướng dẫn cài Lucky Player.' },
    ],
  },
  {
    title: 'Audit & vận hành',
    cards: [
      { href: '/audit-log',  icon: 'description', label: 'Audit log',   description: 'Nhật ký mọi hành động.', elevatedOnly: true },
      { href: '/api/health', icon: 'favorite',    label: 'Healthcheck', description: 'Trạng thái database và các dịch vụ.' },
    ],
  },
  {
    title: 'Tài nguyên chung',
    cards: [
      { href: '/settings/mail-resources', icon: 'mail', label: 'Mail Resources', description: 'Kho email dùng chung có xác thực 2 lớp.' },
      { href: '/settings/catalog', icon: 'layers', label: 'Catalog · Danh mục', description: 'Danh mục lựa chọn dùng chung của toàn hệ.', minRole: 'FOUNDER' },
      { href: '/settings/ai-keys', icon: 'settings', label: 'AI Keys', description: 'Personal AI keys + duyệt yêu cầu grant cho STAFF.' },
      { href: '/settings/enrichment-providers', icon: 'insights', label: 'Enrichment Providers', description: 'Multi-tenant key GoAnyAPI + duyệt yêu cầu grant cho STAFF.', minRole: 'LEADER' },
    ],
  },
  {
    title: 'SYSTEM',
    cards: [
      { href: '/settings/debug-playbook', icon: 'science', label: 'Debug Playbook', description: 'Playbook debug và nâng cấp từng panel.', elevatedOnly: true },
    ],
  },
];

export default async function SettingsPage() {
  const session = await requireSession();
  const role = (await getEffectiveRole(session)).wsRole ?? '';

  const canSee = (card: Card) => (!card.elevatedOnly || session.isElevated) && (!card.minRole || hasAtLeast(role, card.minRole));
  const visibleGroups = GROUPS.map((g) => ({ ...g, cards: g.cards.filter(canSee) })).filter((g) => g.cards.length > 0);

  return (
    <div>
      <h1 className="text-2xl font-strong mb-1">Settings</h1>
      <p className="muted text-sm mb-6">Trung tâm cấu hình Lucky CRM.</p>

      {visibleGroups.map((g) => (
        <section key={g.title} className="mb-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide muted mb-3">{g.title}</h2>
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
