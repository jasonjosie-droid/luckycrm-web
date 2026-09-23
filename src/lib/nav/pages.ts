// IA v2 · N2c (2026-08-12) — MỘT NGUỒN cho danh sách trang search.
// Trước N2c, `lib/search.ts` PAGES (24) và `api/search/route.ts` PAGES (19)
// là hai bản gõ tay đã drift 7 chỗ (PLAN-IA §4.5j-A). Gom về đây để chống
// luật mẹ second-copy-always-drifts. `settings/page.tsx` là bản thứ 3 (shape
// khác — có icon/description/groups) — nội dung href chốt qua guard đối chứng
// (tests/ia-n2c-search-sync.test.mjs), KHÔNG import từ đây.
//
// Danh sách khớp nav v4 (7 section · 43 item · N2a `cce3d83` + K2a +Alerts) —
// src/components/shell/nav-data.ts SECTIONS.

export type SearchPage = {
  label: string;
  href: string;
  hint: string;
  // K11 (D95): thang mới — trang System-only gán 'LEADER' để search filter khi caller
  // không đủ LEADER (nav-data.ts SECTIONS[6].adminOnly = true ⇒ LEADER+ mới thấy).
  role?: 'LEADER';
};

export const PAGES: SearchPage[] = [
  // Overview (2 · K2a · D49 +Alerts)
  { label: 'Dashboard', href: '/dashboard', hint: 'overview home tổng quan' },
  { label: 'Alerts', href: '/alerts', hint: 'alerts cảnh báo alert engine cid threshold' },

  // Operations (7) · K-AFFPROFILE-MODEL M2 (2026-09-13) +2 · K-CAMPAIGN-ESTIMATOR (2026-09-22 · D456) +2
  { label: 'Affiliate Offers', href: '/affiliate-offers', hint: 'affiliate offer dự án ref commission hoa hồng' },
  { label: 'Affiliate Profiles', href: '/affiliate-profiles', hint: 'affiliate profile persona owner nvminh registration handover' },
  { label: 'Affiliate Accounts', href: '/affiliate-accounts', hint: 'affiliate network account impact cj login password reveal founder' },
  { label: 'Commissions', href: '/commission', hint: 'commission hoa hồng entry netpayout' },
  { label: 'Bid Calculator', href: '/bid-calculator', hint: 'bid calculator break-even ppc giá thầu dự toán chiến dịch estimator' },
  { label: 'Revenue Planner', href: '/revenue-planner', hint: 'revenue planner dự phóng doanh thu winners test budget estimator' },
  { label: 'Mail Resources', href: '/settings/mail-resources', hint: 'gmail 2fa mail resource label' },

  // Tools (6)
  { label: 'Ads Scanner', href: '/ads-scanner', hint: 'ads scanner scan session domain creative' },
  { label: 'Traffic Analysis', href: '/traffic-analysis', hint: 'traffic analysis monthly visits batch enrich' },
  { label: 'Affiliate Programs', href: '/affiliate-programs', hint: 'affiliate program crawl payout discovery' },
  { label: 'SpyHub', href: '/spy-hub', hint: 'spyhub domain advertiser intel library' },
  { label: 'Bulk Campaign', href: '/campaigns/bulk-generator', hint: 'bulk campaign generator preset parse-site' },
  { label: 'Discovery Schedule', href: '/settings/discovery-schedule', hint: 'discovery schedule cron scheduler interval' },

  // Ads (4)
  { label: 'Accounts', href: '/accounts', hint: 'accounts cid google ads tài khoản' },
  { label: 'CID Risk', href: '/cid-risk', hint: 'cid risk chưa gán offer ref' },
  { label: 'Profile Review', href: '/profile-review', hint: 'profile review research verify' },
  { label: 'Import JSON', href: '/import', hint: 'import json envelope manual nhập' },

  // Finance (4)
  { label: 'Analytics Hub', href: '/analytics-hub', hint: 'analytics hub budget ring net profit four tile' },
  { label: 'Fund', href: '/treasury/fund', hint: 'fund treasury quỹ topup contribution p6' },
  { label: 'Reconciliation', href: '/treasury/reconciliation', hint: 'reconciliation đối soát custody balance thất thoát 8-số-hạng K9a' },
  { label: 'Expenses', href: '/expenses', hint: 'expenses chi phí tháng monthly danh mục category exclude fund' },
  { label: 'Scheduled Reports', href: '/reports', hint: 'scheduled reports báo cáo tự động cron' },

  // Management (6)
  { label: 'Employees', href: '/employees', hint: 'employees nhân sự staff' },
  { label: 'KPI', href: '/kpi', hint: 'kpi goal mục tiêu performance' },
  { label: 'Attendance', href: '/attendance', hint: 'attendance chấm công check-in monthly grid' },
  { label: 'Payroll', href: '/payroll', hint: 'payroll lương compute approve paid' },
  { label: 'Gamification', href: '/gamification', hint: 'gamification badge xp level leaderboard' },
  { label: 'Departments', href: '/departments', hint: 'departments phòng ban bộ phận role default' },
  // K1a-NAV6 (2026-08-29 · D291·D302·D297·D301): Activity Log route — trong nav
  // là section Team + founderOnly TẠM; search PAGES chở role=undefined để không
  // filter thêm tại search (server route stub sẽ redirect nếu vai thiếu).
  { label: 'Activity Log', href: '/management', hint: 'activity log nhật ký hoạt động staff founder timeline' },

  // System (18) — nav-data.ts SECTIONS[6].adminOnly = true ⇒ role: 'LEADER'
  { label: 'Users', href: '/users', hint: 'users user account đăng nhập role', role: 'LEADER' },
  { label: 'Workspaces', href: '/workspaces', hint: 'workspaces workspace tenant multi', role: 'LEADER' },
  { label: 'Feature Access', href: '/settings/feature-access', hint: 'feature access grant entitlement', role: 'LEADER' },
  { label: 'Audit Log', href: '/audit-log', hint: 'audit log lịch sử hoạt động', role: 'LEADER' },
  { label: 'API Keys', href: '/api-keys', hint: 'api keys token integration', role: 'LEADER' },
  { label: 'Webhooks', href: '/webhooks', hint: 'webhooks outgoing hook', role: 'LEADER' },
  { label: 'Backups', href: '/backups', hint: 'backups backup restore', role: 'LEADER' },
  { label: 'Notifications', href: '/notifications', hint: 'notifications thông báo', role: 'LEADER' },
  { label: 'Settings', href: '/settings', hint: 'settings cấu hình hub', role: 'LEADER' },
  { label: 'Extension Guide', href: '/extension-guide', hint: 'extension guide cài đặt lucky player', role: 'LEADER' },
  { label: 'Telegram', href: '/telegram', hint: 'telegram bot config test', role: 'LEADER' },
  { label: 'Crawler Tokens', href: '/settings/crawler-tokens', hint: 'crawler tokens key vpn', role: 'LEADER' },
  { label: 'Security', href: '/security', hint: 'security bảo mật totp two-factor 2fa', role: 'LEADER' },
  { label: 'Devices', href: '/devices', hint: 'devices device extension command channel', role: 'LEADER' },
  { label: 'Founder Powers', href: '/settings/founder-powers', hint: 'founder powers admin panel', role: 'LEADER' },
  { label: 'Elevated Mode', href: '/settings/identity-reveal', hint: 'elevated mode identity reveal 2fa step-up nâng quyền founder', role: 'LEADER' },
  { label: 'Permission Console', href: '/settings/permissions', hint: 'permission console PC v2 phân quyền role delegation viewAs', role: 'LEADER' },
  { label: 'Catalog · Danh mục', href: '/settings/catalog', hint: 'catalog danh mục taxonomy currency job title expense category', role: 'LEADER' },
  { label: 'Pandora', href: '/settings/pandora', hint: 'pandora inventory backlog', role: 'LEADER' },
  { label: 'Debug Playbook', href: '/settings/debug-playbook', hint: 'debug playbook fix upgrade panel', role: 'LEADER' },
  { label: 'Money Guide', href: '/help/money', hint: 'help money billing canon explain guide', role: 'LEADER' },
];
