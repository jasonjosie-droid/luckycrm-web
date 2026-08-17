// K7a-v2 · V5 — Khai báo tab của /settings/catalog dưới dạng DỮ LIỆU (D99 vế 3 · D102).
// Cấu trúc phải cho phép thêm tab thứ 5 (OAuth Sheet · khối `S`) mà không viết lại logic.
//
// Ranh giới D102:
// - 4 tab đầu = "Dùng chung mọi nhóm" (workspaceId = NULL cho hầu hết bảng).
// - Tab thứ 5 (chưa tồn tại) = "Chỉ nhóm ⟨tên⟩" (per-workspace) · gác FOUNDER+ độc lập.
// Nhãn phạm vi trên mỗi tab bắt buộc (D102), vì Founder chuyển tab mà không rõ mình vừa đổi
// từ sửa cho cả hệ sang sửa cho một nhóm là chỗ hại thật.

import type { Role } from '@/lib/auth';

export type CatalogTabScope = 'global' | 'per-workspace';

export type CatalogTab = {
  readonly id: string;
  readonly label: string;
  readonly scope: CatalogTabScope;
  readonly minRole: Role;
};

export const CATALOG_TABS: ReadonlyArray<CatalogTab> = [
  { id: 'database',           label: 'Database',      scope: 'global',         minRole: 'FOUNDER' },
  { id: 'currencies',         label: 'Đơn vị tiền',   scope: 'global',         minRole: 'FOUNDER' },
  { id: 'job-titles',         label: 'Chức vụ',       scope: 'global',         minRole: 'FOUNDER' },
  { id: 'expense-categories', label: 'Khoản chi',     scope: 'global',         minRole: 'FOUNDER' },
  // K7c-α · D102 · D128b · tab 5 gắn per-workspace, FOUNDER+ độc lập với 4 tab
  // trên. Nếu về sau 4 tab đầu nới xuống LEADER, tab này VẪN FOUNDER+.
  { id: 'aos-sheet',          label: 'AOS Sheet',     scope: 'per-workspace',  minRole: 'FOUNDER' },
];

export function scopeLabel(scope: CatalogTabScope, workspaceName?: string | null): string {
  if (scope === 'global') return 'Dùng chung mọi nhóm';
  return workspaceName ? `Chỉ nhóm "${workspaceName}"` : 'Chỉ nhóm hiện tại';
}
