// go-live-3f X2a (2026-08-03): PURE registry of per-workspace Founder powers.
// Zero server imports so this is safe to import in client components / nav data.
// Absence of a FounderPowerGrant row for (workspaceId, powerKey) = DENY (default OFF).
// K11 (D95): thang 3 bậc — isElevated bypass; LEADER/STAFF never checked here.
//
// K13 · V3 (D121d) — 3 công tắc `member.invite.leader/.staff/.role.promote` BỎ HẲN.
// Quyền mời nay SUY TỪ VAI (invite-ladder.mjs), không tra bảng cấp. Vắng-dòng-là-cấm
// đã sinh ra bệnh "bảng grant rỗng từ ngày đầu" (L20 · E19). Muốn thu quyền mời của
// một nhóm về sau ⇒ dòng THU HỒI tường minh, CẤM đảo nghĩa của bảng này.

export const FOUNDER_POWERS = {
  // Membership management
  'member.remove':           { label: 'Xoá thành viên', danger: true,  group: 'MEMBERSHIP' },

  // Workspace lifecycle
  'workspace.rename':        { label: 'Đổi tên workspace', danger: false, group: 'WORKSPACE' },
  'workspace.delete':        { label: 'Xoá workspace', danger: true, group: 'WORKSPACE' },

  // Data / export
  'export.bulk':             { label: 'Bulk export CSV/XLSX', danger: true, group: 'DATA' },
  'audit.view':              { label: 'Xem audit log workspace', danger: false, group: 'DATA' },

  // Money / billing
  'billing.spend_uncap':     { label: 'Chi tiêu không cap ngân sách', danger: true, group: 'BILLING' },
  'treasury.expense.create': { label: 'Tạo expense entry', danger: false, group: 'BILLING' },

  // Token / integration
  'lpp_token.rotate_others': { label: 'Rotate/revoke token của member khác', danger: true, group: 'TOKEN' },
  'apikey.manage':           { label: 'Tạo/xoá API key external', danger: true, group: 'TOKEN' },

  // Meta
  'feature_grant.selfgrant': { label: 'Tự grant premium module', danger: true, group: 'META' },
} as const;

export type FounderPowerKey = keyof typeof FOUNDER_POWERS;
export const FOUNDER_POWER_KEYS = Object.keys(FOUNDER_POWERS) as FounderPowerKey[];

export function isFounderPowerKey(k: string): k is FounderPowerKey {
  return Object.prototype.hasOwnProperty.call(FOUNDER_POWERS, k);
}
