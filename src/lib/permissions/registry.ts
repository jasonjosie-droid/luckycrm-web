// K6-α · V1 · PC v2 REGISTRY — 23 quyền · 3 nhóm (data-only · client-safe)
// (K3c-ACT-UI · 2026-08-29 · D297·D301·D307·D308 · bump 21→22 CÓ CHỦ ĐÍCH khuôn
//  D108 · thêm 'activity_log' vào PERMISSIONS_FEATURES · seed FOUNDER only.)
// (K-TRAFFIC-V2-β · 2026-09-11 · D394 · bump 22→23 · thêm 'enrich-key-approve'
//  vào PERMISSIONS_FEATURES · seed FOUNDER only · Leader phải được tick riêng.)
//
// D44 · D71 · §3.3 INTENT_LOG. Khai nguồn sự thật cho PC v2 · K6-β dùng cho
// (a) Prisma Permission model (M11), (b) UI ma trận `/settings/permissions`,
// (c) runtime resolver `resolvePermission(wsId, userId, key)`, (d) client
// components ẩn/hiện ô theo `hasPermission()`.
//
// Ranh giới CỨNG:
//   - CẤM import từ @/lib/db · @/lib/auth · @/lib/prisma · @/lib/access · '../..'
//     server-only. File phải bundle được vào client (nav-data, PC UI matrix).
//   - CẤM khai default grants per role — thuộc K6-β delegation. Nếu K6-β cần
//     "nhóm quyền mặc định theo role" (D44) thì dựng bảng `ROLE_DEFAULT_GRANTS`
//     riêng, không chèn vào PERMISSION_META.
//   - Tên key = string literal ổn định, dùng làm khoá `(workspaceId, userId, permKey)`
//     ở K6-β. Đổi tên = migration data ⇒ không đổi tuỳ tiện.

export type PermissionGroup = 'metrics' | 'tools' | 'features';

// Union chặt — const array [number] type dưới lấy `typeof … [number]` để tsc
// canh chính xác 22 key (không nới thành `string`).
export const PERMISSIONS_METRICS = [
  'commission',
  'totalPay',
  'totalAds',
  'totalBonus',
  'expense',
  'fund',
  'payroll',
  'perCid',
] as const; // 8 · CANON v2 · D31b totalBonus (không netCostDebt)

export const PERMISSIONS_TOOLS = [
  'tools_menu',
  'campaigns.bulk-generator',
  'metaspy.ads-scanner',
  'metaspy.traffic-analysis',
  'metaspy.affiliate-programs',
  'metaspy.spy-hub',
  'settings.discovery-schedule',
] as const; // 7 · D71 tools_menu + 6 công cụ · khớp GATED_FEATURES 6

export const PERMISSIONS_FEATURES = [
  'create_offer',
  'edit_offer',
  'blacklist_offer',
  'assign_cid',
  'commission_entry',
  'export_sheet',
  // K3c-ACT-UI (2026-08-29 · D297·D301·D307·D308): Activity Log surface at
  // /management. FOUNDER seed default (defaults.ts); LEADER/STAFF nhận qua tick
  // PC v2 (D067 vế tick per-user · D073 workspace grant beats role floor).
  // Nav gate 2-lớp qua Lối B (NavItem.overrideByPermKey field · nav-data.ts:119
  // · visibleSectionsForRole check grantedPermKeys superset).
  'activity_log',
  // K-TRAFFIC-V2-β (2026-09-11 · D394): duyệt yêu cầu grant EnrichmentProviderKey.
  // FOUNDER seed default (defaults.ts); LEADER phải được Founder tick PC v2
  // (chặt hơn D361 default LEADER-approve — enrichment key cần Founder cấp
  // capability trước khi Leader duyệt được). Gate ở /api/enrichment/keys/request
  // GET + PATCH.
  'enrich-key-approve',
] as const; // 8

export const PERMISSIONS_ALL = [
  ...PERMISSIONS_METRICS,
  ...PERMISSIONS_TOOLS,
  ...PERMISSIONS_FEATURES,
] as const; // 23 total

export type PermissionMetric = (typeof PERMISSIONS_METRICS)[number];
export type PermissionTool = (typeof PERMISSIONS_TOOLS)[number];
export type PermissionFeature = (typeof PERMISSIONS_FEATURES)[number];
export type PermissionKey = (typeof PERMISSIONS_ALL)[number];

export type PermissionMeta = {
  key: PermissionKey;
  group: PermissionGroup;
  label: string;
  description?: string;
};

export const PERMISSION_META: Record<PermissionKey, PermissionMeta> = {
  // ─── Metrics (§3.3 PC v2 · CANON v2) ────────────────────────────────
  commission: { key: 'commission', group: 'metrics', label: 'Commission (hoa hồng thu)' },
  totalPay: { key: 'totalPay', group: 'metrics', label: 'Total Pay' },
  totalAds: { key: 'totalAds', group: 'metrics', label: 'Total Ads (NetCost)' },
  totalBonus: { key: 'totalBonus', group: 'metrics', label: 'Total Bonus (khuyến mãi Google)' },
  expense: { key: 'expense', group: 'metrics', label: 'Chi phí' },
  fund: { key: 'fund', group: 'metrics', label: 'Quỹ chung' },
  payroll: { key: 'payroll', group: 'metrics', label: 'Payroll' },
  perCid: { key: 'perCid', group: 'metrics', label: 'Per-CID metrics' },

  // ─── Tools (D71 · khớp features.ts GATED_FEATURES 6 + tools_menu) ───
  tools_menu: { key: 'tools_menu', group: 'tools', label: 'Menu Công cụ' },
  'campaigns.bulk-generator': { key: 'campaigns.bulk-generator', group: 'tools', label: 'Bulk Campaign' },
  'metaspy.ads-scanner': { key: 'metaspy.ads-scanner', group: 'tools', label: 'Ads Scanner' },
  'metaspy.traffic-analysis': { key: 'metaspy.traffic-analysis', group: 'tools', label: 'Traffic Analysis' },
  'metaspy.affiliate-programs': { key: 'metaspy.affiliate-programs', group: 'tools', label: 'Affiliate Programs' },
  'metaspy.spy-hub': { key: 'metaspy.spy-hub', group: 'tools', label: 'SpyHub · Radar' },
  'settings.discovery-schedule': { key: 'settings.discovery-schedule', group: 'tools', label: 'Discovery Schedule' },

  // ─── Features ────────────────────────────────────────────────────────
  create_offer: { key: 'create_offer', group: 'features', label: 'Tạo offer' },
  edit_offer: { key: 'edit_offer', group: 'features', label: 'Sửa offer' },
  blacklist_offer: { key: 'blacklist_offer', group: 'features', label: 'Blacklist offer' },
  assign_cid: { key: 'assign_cid', group: 'features', label: 'Assign CID' },
  commission_entry: { key: 'commission_entry', group: 'features', label: 'Nhập hoa hồng' },
  export_sheet: { key: 'export_sheet', group: 'features', label: 'Xuất sheet' },
  // K3c-ACT-UI (D297·D301) — quyền xem Nhật ký hoạt động (/management). Seed
  // FOUNDER; LEADER via tick PC v2; STAFF không có (D307 no staff notice).
  activity_log: { key: 'activity_log', group: 'features', label: 'Nhật ký hoạt động' },
  // K-TRAFFIC-V2-β · D394 — Founder grants Leader capability to approve
  // enrichment provider key grant requests (chặt hơn D361 default LEADER-approve).
  'enrich-key-approve': { key: 'enrich-key-approve', group: 'features', label: 'Duyệt Enrichment Provider Key', description: 'Duyệt/từ chối yêu cầu grant enrichment provider key (GoAnyAPI · v.v.). Founder mặc định; Leader phải được tick.' },
};

export function isPermissionKey(k: string): k is PermissionKey {
  return Object.prototype.hasOwnProperty.call(PERMISSION_META, k);
}
