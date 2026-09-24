// K1a-NAV6 (2026-08-29 · D291·D302·D067·D073·D198·D299) — 6 section EN · 46 item.
// Source of truth: plans/20260829-lkcrm-v2/PLAN.md §5-K1a · BẢNG V0 MASTER duyệt.
// Regroup 7→6 section theo D302 ("Overview·Operations·Finance·Tools·Team·Admin"):
//   · rename 'management' → 'team' · rename 'system' → 'admin'
//   · XÓA section 'ads' — 4 item (accounts·cid-risk·profile-review·import) gộp
//     vào 'operations' (Jason phán α · Ads = tab trong offer detail, section
//     nav gộp lại theo trục ProjectOS)
//   · MOVE '/help/money' (Money Guide) : admin → finance
//   · MOVE '/settings/mail-resources' (Mail Resources) : operations → admin
//   · ADD '/management' (Activity Log) vào team · founderOnly: true TẠM (K1a);
//     K3c wave-3 UPGRADE sang gate 2-layer sau khi cấp permKey activity_log.
// Route path 0 đổi (D291) — chỉ regroup data.
//
// 2-tier layout (RailNav + DrawerNav) GIỮ NGUYÊN — luật 15 chỉ đổi data.
// Gate model D198·D299: nav ẨN HẲN nếu ngoài quyền, KHÔNG lock-mờ.
// Per-item flags GIỮ NGUYÊN từ IA v2 · K1b/K1c/K11 (elevatedOnly/founderOnly/leaderOnly).
//
// K1a-NAV6 V3 (2026-08-29) — WIRE TICK PER-USER (D067·D044·D183):
//   Signature `visibleSectionsForRole` mở rộng thêm param `grantedToolPermKeys`
//   (Set<string> — subset của PERMISSIONS_TOOLS cấp cho user). Filter mới:
//     (i)  section Tools ẨN nếu vắng `tools_menu` permKey (§5-D MASTER phán a);
//     (ii) mỗi gated tool item hiện KHI:
//          (workspace grant href · D073) ∧ (isElevated HOẶC per-user tick permKey
//          tương ứng — D067 vế tick per-user cho LEADER/STAFF).
//   Bảng map `href → permKey` = `GATED_FEATURES` (features.ts) qua helper
//   `hrefToToolPermKey`. Layout server (src/app/(dash)/layout.tsx) call
//   `getGrantedPermissions(session)` → filter `PERMISSIONS_TOOLS` subset →
//   pass prop. RULE-7: nav-data.ts client-reachable, KHÔNG import server-only.

import type { IconName } from './icons';
import { GATED_HREFS, hrefToToolPermKey } from '@/lib/features';
// K11 (D95): dẫn xuất từ helper thuần — nav-data.ts là client-reachable, KHÔNG import
// auth.ts (kéo theo prisma/cookies/jose). role-rank.mjs sidecar chỉ toán học, bundle được.
import { hasAtLeastRank } from '@/lib/role-rank.mjs';

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  badge?: 'NEW' | 'dot';
  elevatedOnly?: boolean;   // filtered out unless isElevated (respects elevation)
  founderOnly?: boolean;  // KT K1b (D45): SYSTEM/FOUNDER only
  leaderOnly?: boolean;   // SYSTEM/FOUNDER/LEADER only
  // K3c-ACT-UI (2026-08-29 · D297·D301·D067 · Lối B MASTER phán) — 2-lớp gate
  // qua flag DỮ LIỆU (không rework kiến trúc). Khi item mang `founderOnly:true`
  // và người dùng KHÔNG FOUNDER+, gate MỞ override NẾU permKey nêu ở đây có
  // trong `grantedPermKeys` (superset user permKeys tại workspace hiện tại).
  // Vd: `/management` `founderOnly:true` + `overrideByPermKey:'activity_log'`
  // ⇒ LEADER thấy KHI có tick `activity_log` (D067 vế tick per-user); STAFF
  // không seed default (D307) nên không thấy trừ khi Founder cấp tick.
  overrideByPermKey?: string;
};

export type NavSection = {
  key: string;
  icon: IconName;
  label: string;
  items: NavItem[];
  adminOnly?: boolean;    // K11: SYSTEM + LEADER+ only (nhãn cờ giữ nguyên, ngưỡng = LEADER)
  // PERF-01α · V2 (D161·L23·L26 · D163 vế 4 Dễ Điều Chuyển) · Cờ SECTION-level:
  // `false` ⇒ MỌI `<Link>` sub-item của section render với `prefetch={false}`.
  // Đặt ở section (không item) để: (a) thêm item mới vào section tự thừa hưởng;
  // (b) dời item qua section khác ⇒ tự nhận `prefetch` của section đích (đúng
  // bản chất: flag theo "menu bung nhiều item cùng lúc", không theo item cụ thể).
  // `undefined` = Next default (prefetch=true) — 6 section cũ tương thích 100%.
  prefetch?: boolean;
};

// 6 section · 46 item = 2+6+5+6+7+20. K1a-NAV6 · BẢNG V0 duyệt.
// Đếm KHÔNG bao gồm Leaderboard (nested tab của /employees — N3).
export const SECTIONS: NavSection[] = [
  {
    key: 'overview', icon: 'view_apps', label: 'Overview',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: 'donut_small' },
      { href: '/alerts', label: 'Alerts', icon: 'notification_important' },
    ],
  },
  {
    // PERF-01α · V2 · MỘT DÒNG (Jason L26 · section-level prefetch flag).
    // K1a-NAV6: gộp 4 item Ads cũ (accounts·cid-risk·profile-review·import) vào đây.
    // Thứ tự theo trục ProjectOS: offer → account → risk/review → import → commission.
    key: 'operations', icon: 'business_chip', label: 'Operations', prefetch: false,
    items: [
      { href: '/affiliate-offers', label: 'Affiliate Offers', icon: 'handshake' },
      // K-AFFPROFILE-MODEL M2 (2026-09-13 · Master 2 · D412/D423) +2 items after
      // /affiliate-offers: profiles first (persona-first per D399), then accounts
      // (network credentials). X-03 hide handled at RSC render — items appear
      // for every workspace member (STAFF+) since visibleProfilesFilter caps to
      // their own rows anyway; empty visibility falls back to empty list, not
      // hidden nav row (D412 intent: page is CRUD surface, always reachable).
      { href: '/affiliate-profiles', label: 'Affiliate Profiles', icon: 'contact_page' },
      { href: '/affiliate-accounts', label: 'Affiliate Accounts', icon: 'key' },
      { href: '/accounts', label: 'Accounts', icon: 'badge' },
      { href: '/cid-risk', label: 'CID Risk', icon: 'shield' },
      { href: '/profile-review', label: 'Profile Review', icon: 'how_to_reg' },
      { href: '/import', label: 'Import JSON', icon: 'file_upload' },
      { href: '/commission', label: 'Commissions', icon: 'receipt_long' },
      // K-CAMPAIGN-ESTIMATOR (2026-09-22 · D456 · block α) — 2 tiện ích dự toán
      // TRƯỚC chiến dịch, STAFF-visible, tách biệt (D454 · KHÔNG đọc dữ liệu
      // LKCRM). Icon = SVG IconName CÓ SẴN (Master phán B · KHÔNG mint icon mới).
      { href: '/bid-calculator', label: 'Bid Calculator', icon: 'attach_money' },
      { href: '/revenue-planner', label: 'Revenue Planner', icon: 'trending_up' },
    ],
  },
  {
    // K1a-NAV6: + '/help/money' dời từ Admin (section System cũ) sang đây.
    key: 'finance', icon: 'finance_mode', label: 'Finance',
    items: [
      { href: '/analytics-hub', label: 'Analytics Hub', icon: 'bar_chart_4_bars', leaderOnly: true },
      { href: '/treasury/fund', label: 'Fund', icon: 'garage_money', leaderOnly: true },
      { href: '/treasury/reconciliation', label: 'Reconciliation', icon: 'checklist', leaderOnly: true },
      { href: '/expenses', label: 'Expenses', icon: 'checkbook', leaderOnly: true },
      { href: '/reports', label: 'Scheduled Reports', icon: 'assessment', leaderOnly: true },
      { href: '/help/money', label: 'Money Guide', icon: 'help' },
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
    // K1a-NAV6: rename 'management' → 'team' + ADD '/management' (Activity Log)
    // với founderOnly: true TẠM. K3c wave-3 UPGRADE sang gate 2-layer khi cấp
    // permKey activity_log.
    key: 'team', icon: 'diversity_2', label: 'Team',
    items: [
      { href: '/employees', label: 'Employees', icon: 'group' },
      { href: '/kpi', label: 'KPI', icon: 'target' },
      { href: '/attendance', label: 'Attendance', icon: 'event_available' },
      { href: '/payroll', label: 'Payroll', icon: 'account_balance_wallet', leaderOnly: true },
      { href: '/gamification', label: 'Gamification', icon: 'emoji_events' },
      { href: '/departments', label: 'Departments', icon: 'account_tree', leaderOnly: true },
      { href: '/management', label: 'Activity Log', icon: 'article', founderOnly: true, overrideByPermKey: 'activity_log' },
    ],
  },
  {
    // K1a-NAV6: rename 'system' → 'admin' + '/help/money' dời đi + '/settings/mail-resources' dời vào.
    key: 'admin', icon: 'api', label: 'Admin',
    adminOnly: true,
    items: [
      // 10 item demo có route thật (thứ tự demo R2)
      { href: '/users', label: 'Users', icon: 'admin_panel_settings', founderOnly: true },
      { href: '/workspaces', label: 'Workspaces', icon: 'workspaces', founderOnly: true },
      { href: '/settings/feature-access', label: 'Feature Access', icon: 'star', elevatedOnly: true },
      { href: '/audit-log', label: 'Audit Log', icon: 'description', founderOnly: true },
      { href: '/api-keys', label: 'API Keys', icon: 'key', founderOnly: true },
      { href: '/webhooks', label: 'Webhooks', icon: 'webhook', founderOnly: true },
      { href: '/backups', label: 'Backups', icon: 'backup', elevatedOnly: true },
      { href: '/notifications', label: 'Notifications', icon: 'notifications' },
      { href: '/settings', label: 'Settings', icon: 'settings' },
      { href: '/extension-guide', label: 'Extension Guide', icon: 'extension' },
      // 8 item nối tiếp
      { href: '/telegram', label: 'Telegram', icon: 'send' },
      { href: '/settings/crawler-tokens', label: 'Crawler Tokens', icon: 'vpn_key', founderOnly: true },
      { href: '/security', label: 'Security', icon: 'lock', founderOnly: true },
      { href: '/devices', label: 'Devices', icon: 'devices', elevatedOnly: true },
      { href: '/settings/founder-powers', label: 'Founder Powers', icon: 'admin_panel_settings', elevatedOnly: true },
      // D468 (Block 2b): elevated-mode activation entry — visible to any FOUNDER
      // (founderOnly, NOT elevatedOnly: a Founder must reach it to activate 2FA
      // step-up). Was URL-only (unreachable) before.
      { href: '/settings/identity-reveal', label: 'Elevated Mode', icon: 'verified_user', founderOnly: true },
      // §K6-β2b-2 · Permission Console (PC v2 · D178·D179 hình A′). Cờ `leaderOnly`
      // đã có sẵn (dùng ở 8 chỗ khác) — STAFF không thấy (D179/L36).
      // K1a-NAV6 §5-C Jason phán α: giữ ở Admin.
      { href: '/settings/permissions', label: 'Permission Console', icon: 'verified_user', leaderOnly: true },
      { href: '/settings/catalog', label: 'Catalog', icon: 'layers', founderOnly: true },
      { href: '/settings/pandora', label: 'Pandora', icon: 'inventory_2', elevatedOnly: true },
      { href: '/settings/debug-playbook', label: 'Debug Playbook', icon: 'bug_report', elevatedOnly: true },
      // K1a-NAV6: dời từ Operations sang Admin.
      { href: '/settings/mail-resources', label: 'Mail Resources', icon: 'mail' },
    ],
  },
];

// K11 (D95): thang 3 bậc — FOUNDER > LEADER > STAFF. SYSTEM là trạng thái (bypass).
// elevatedOnly items are filtered out unless isElevated (respects elevation).
// founderOnly items (KT K1b · D45) hidden from LEADER-tier; only SYSTEM/FOUNDER see them.
// LEADER retains section-level visibility (adminOnly, D27).
// Gated feature hrefs (GATED_HREFS) — K1a-NAV6 V3 wire GATE 2-LAYER cho MỌI vai:
//   (a) workspace phải được cấp (nhóm THẮNG — D73: not granted ⇒ hidden even from Founder), AND
//   (b) per-user tick permKey tương ứng qua PC v2 (D67·D44·D183 · seed defaults
//       thành Permission rows: FOUNDER seed đủ tools_menu + 6 tools tại seed
//       point, LEADER/STAFF phải được tick per-user thì mới thấy).
// Section Tools ẨN cho vai NGOÀI-SYSTEM nếu vắng permKey `tools_menu` (§5-D · MASTER phán a).
// isElevated shortcut ensures a missing/empty grant list never hides a route from the
// system identity. Dẫn xuất bậc từ role-rank.mjs (client-safe, không I/O).
export function visibleSectionsForRole(
  role: string,
  isElevated = false,
  grantedHrefs: string[] = [],
  grantedToolPermKeys: string[] = [],
  // K3c-ACT-UI (2026-08-29 · D297·D301·D067 · Lối B) — superset user permKeys
  // (tất cả permKey user có tại workspace hiện tại, KHÔNG chỉ subset TOOLS).
  // Dùng cho check `NavItem.overrideByPermKey` (mở override khi item mang
  // `founderOnly:true` mà user có tick permKey cụ thể — vd activity_log).
  // Layout server (src/app/(dash)/layout.tsx) truyền nguyên `grantedPerms` từ
  // `getGrantedPermissions(session)`. RULE-7 wire boundary = string[].
  grantedPermKeys: string[] = [],
): NavSection[] {
  // D470 (HF-1): rank tiers by REAL membership role — isElevated only unlocks the
  // elevatedOnly / gated capability items below, never a rank override.
  const isLeaderOrAbove = hasAtLeastRank(role, 'LEADER');
  const isFounderOrAbove = hasAtLeastRank(role, 'FOUNDER');
  const isAdmin = isLeaderOrAbove;
  const granted = new Set(grantedHrefs);
  const gated = new Set(GATED_HREFS);
  const toolPermKeys = new Set(grantedToolPermKeys);
  const permKeys = new Set(grantedPermKeys);
  return SECTIONS
    .filter((s) => !s.adminOnly || isAdmin)
    // §5-D · Section Tools ẨN nếu vắng `tools_menu` (MASTER phán a). SYSTEM bypass.
    .filter((s) => s.key !== 'tools' || isElevated || toolPermKeys.has('tools_menu'))
    .map((s) => ({
      ...s,
      items: s.items.filter((it) => {
        if (it.elevatedOnly && !isElevated) return false;
        // K3c-ACT-UI (Lối B) · pre-compute override open state — giữ shape
        // `if (founderOnly && !isFounderOrAbove ...) return false;` để landed
        // regex (K1b · kt-k1b-role-tier) không đứt (feedback_source_truth_guard
        // _regex_anchors: neo cú pháp không neo phong cách).
        const overrideOpen = !!(it.overrideByPermKey && permKeys.has(it.overrideByPermKey));
        if (it.founderOnly && !isFounderOrAbove && !overrideOpen) return false;
        if (it.leaderOnly && !isLeaderOrAbove) return false;
        if (gated.has(it.href) && !isElevated) {
          // Layer 1 · D073 · workspace grant
          if (!granted.has(it.href)) return false;
          // Layer 2 · D067 · per-user tick permKey (SYSTEM đã bypass isElevated check trên)
          const permKey = hrefToToolPermKey(it.href);
          if (!permKey || !toolPermKeys.has(permKey)) return false;
        }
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
