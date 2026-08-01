import { prisma } from './db';

export type PermissionDef = { key: string; group: string; label: string; description?: string; weight?: number };

export const PERMISSION_CATALOG: PermissionDef[] = [
  // ACCOUNTS
  { key: 'accounts.view',         group: 'ACCOUNTS',  label: 'Xem tài khoản',          description: 'Xem list CID và detail' },
  { key: 'accounts.edit',         group: 'ACCOUNTS',  label: 'Sửa tài khoản',          description: 'Gán project/employee, sửa note' },
  { key: 'accounts.delete',       group: 'ACCOUNTS',  label: 'Xoá tài khoản',          description: 'Permanently remove CID' },
  { key: 'accounts.spend_view',   group: 'ACCOUNTS',  label: 'Xem chi tiêu / billing', description: 'Balance, threshold, total spend' },
  { key: 'accounts.assign',       group: 'ACCOUNTS',  label: 'Gán nhân sự cho CID',    description: 'Đổi assignedEmployee' },

  // CAMPAIGNS
  { key: 'campaigns.view',        group: 'CAMPAIGNS', label: 'Xem campaign' },
  { key: 'campaigns.create',      group: 'CAMPAIGNS', label: 'Tạo / chỉnh campaign metric' },
  { key: 'campaigns.budget_edit', group: 'CAMPAIGNS', label: 'Sửa budget campaign' },

  // ALERTS
  { key: 'alerts.view',           group: 'ALERTS',    label: 'Xem alert' },
  { key: 'alerts.ack',            group: 'ALERTS',    label: 'Acknowledge alert' },
  { key: 'alerts.resolve',        group: 'ALERTS',    label: 'Resolve alert' },
  { key: 'alerts.run_scan',       group: 'ALERTS',    label: 'Chạy stale-scan toàn hệ thống' },

  // AI
  { key: 'ai.generate',           group: 'AI',        label: 'Generate AI insight', description: 'Gọi Claude/Gemini' },
  { key: 'ai.delete',             group: 'AI',        label: 'Xoá AI insight' },

  // HR / Tasks
  { key: 'tasks.view',            group: 'HR',        label: 'Xem task' },
  { key: 'tasks.create',          group: 'HR',        label: 'Tạo task' },
  { key: 'tasks.assign',          group: 'HR',        label: 'Gán task cho nhân sự khác' },
  { key: 'employees.view',        group: 'HR',        label: 'Xem nhân sự' },
  { key: 'employees.edit',        group: 'HR',        label: 'Sửa nhân sự' },
  { key: 'employees.delete',      group: 'HR',        label: 'Disable nhân sự' },
  { key: 'departments.manage',    group: 'HR',        label: 'Quản lý department' },
  { key: 'attendance.manual',     group: 'HR',        label: 'Thêm/sửa attendance thủ công' },

  // FINANCE
  { key: 'finance.payroll_view',  group: 'FINANCE',   label: 'Xem payroll' },
  { key: 'finance.payroll_edit',  group: 'FINANCE',   label: 'Compute / sửa bonus / deduction payroll' },
  { key: 'finance.payroll_approve', group: 'FINANCE', label: 'Approve payroll' },
  { key: 'finance.payroll_pay',   group: 'FINANCE',   label: 'Mark paid' },

  // ADMIN
  { key: 'admin.users',           group: 'ADMIN',     label: 'Quản lý User account' },
  { key: 'admin.telegram',        group: 'ADMIN',     label: 'Cấu hình Telegram' },
  { key: 'admin.audit',           group: 'ADMIN',     label: 'Xem audit log' },
  { key: 'admin.permissions',     group: 'ADMIN',     label: 'Sửa permission matrix' },
  { key: 'admin.badges',          group: 'ADMIN',     label: 'Quản lý badge catalog' },

  // EXTENSION
  { key: 'extension.import',      group: 'EXTENSION', label: 'Manual JSON import' },

  // CRAWLER (P7 Foundation, 2026-08-01)
  { key: 'crawl.view',            group: 'CRAWLER',   label: 'Xem crawl / affiliate / spy result' },
  { key: 'crawl.trigger',         group: 'CRAWLER',   label: 'Trigger crawl / spy scan / bulk campaign gen', description: 'MASTERMIND + OWNER + ADMIN + MANAGER' },
  { key: 'crawl.schedule_edit',   group: 'CRAWLER',   label: 'Sửa Discovery Schedule (cadence per platform)', description: 'MASTERMIND + OWNER only' },
  { key: 'crawl.proxy_manage',    group: 'CRAWLER',   label: 'Quản lý Proxy Pool', description: 'MASTERMIND + OWNER only' },
];

export const ROLE_DEFAULTS: Record<string, Set<string>> = {
  OWNER: new Set(PERMISSION_CATALOG.map((p) => p.key)),
  ADMIN: new Set(PERMISSION_CATALOG.filter((p) => p.key !== 'finance.payroll_pay').map((p) => p.key)),
  MANAGER: new Set([
    'accounts.view', 'accounts.edit', 'accounts.spend_view', 'accounts.assign',
    'campaigns.view', 'campaigns.budget_edit',
    'alerts.view', 'alerts.ack', 'alerts.resolve',
    'ai.generate',
    'tasks.view', 'tasks.create', 'tasks.assign',
    'employees.view', 'employees.edit',
    'attendance.manual',
    'finance.payroll_view',
    'extension.import',
    'crawl.view', 'crawl.trigger',
  ]),
  MEDIA_BUYER: new Set([
    'accounts.view', 'accounts.spend_view',
    'campaigns.view',
    'alerts.view', 'alerts.ack',
    'ai.generate',
    'tasks.view', 'tasks.create',
    'employees.view',
    'crawl.view',
  ]),
  VIEWER: new Set([
    'accounts.view',
    'campaigns.view',
    'alerts.view',
    'tasks.view',
    'employees.view',
    'crawl.view',
  ]),
};

export type ResolvedPermissions = Record<string, { granted: boolean; source: 'ROLE' | 'DEPARTMENT' | 'PERSONAL' }>;

export async function resolvePermissionsForEmployee(employeeId: number): Promise<ResolvedPermissions> {
  const employee = await prisma.employee.findUnique({
    where: { id: employeeId },
    include: {
      permissions: true,
      department: { include: { permissions: true } },
    },
  });
  if (!employee) return {};
  const role = employee.role;
  const out: ResolvedPermissions = {};
  const roleSet = ROLE_DEFAULTS[role] || new Set<string>();

  for (const p of PERMISSION_CATALOG) {
    out[p.key] = { granted: roleSet.has(p.key), source: 'ROLE' };
  }
  if (employee.department) {
    for (const dp of employee.department.permissions) {
      out[dp.permissionKey] = { granted: dp.granted, source: 'DEPARTMENT' };
    }
  }
  for (const ep of employee.permissions) {
    out[ep.permissionKey] = { granted: ep.granted, source: 'PERSONAL' };
  }
  return out;
}

export async function seedPermissionCatalog(): Promise<number> {
  let inserted = 0;
  for (const p of PERMISSION_CATALOG) {
    const existing = await prisma.permission.findUnique({ where: { key: p.key } });
    if (existing) {
      await prisma.permission.update({ where: { key: p.key }, data: { group: p.group, label: p.label, description: p.description || null } });
      continue;
    }
    await prisma.permission.create({ data: { key: p.key, group: p.group, label: p.label, description: p.description || null, weight: p.weight || 0 } });
    inserted++;
  }
  return inserted;
}

export async function hasPermission(employeeId: number, permissionKey: string): Promise<boolean> {
  const resolved = await resolvePermissionsForEmployee(employeeId);
  return !!resolved[permissionKey]?.granted;
}
