import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleAccountsFilter, visibleEmployeesFilter, visibleProjectsFilter, visibleCidList } from '@/lib/access';
import { getActiveEmployeeId } from '@/lib/employee-context';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PAGES = [
  { label: 'Dashboard', href: '/dashboard', hint: 'dashboard tổng quan overview' },
  { label: 'Accounts', href: '/accounts', hint: 'cid tài khoản account' },
  { label: 'Campaigns', href: '/campaigns', hint: 'campaign chiến dịch' },
  { label: 'Alerts', href: '/alerts', hint: 'alert cảnh báo' },
  { label: 'AI insights', href: '/ai', hint: 'ai claude gemini' },
  { label: 'Employees', href: '/employees', hint: 'nhân sự employee' },
  { label: 'Departments', href: '/departments', hint: 'bộ phận department' },
  { label: 'Projects', href: '/projects', hint: 'project' },
  { label: 'Tasks', href: '/tasks', hint: 'task việc' },
  { label: 'Attendance', href: '/attendance', hint: 'chấm công attendance' },
  { label: 'Payroll', href: '/payroll', hint: 'payroll lương' },
  { label: 'KPI', href: '/kpi', hint: 'kpi goal' },
  { label: 'Gamification', href: '/gamification', hint: 'gamification level badge xp' },
  { label: 'Notifications', href: '/notifications', hint: 'notifications' },
  { label: 'Scheduled reports', href: '/reports', hint: 'reports scheduled cron' },
  { label: 'Telegram', href: '/telegram', hint: 'telegram bot' },
  { label: 'Users', href: '/users', hint: 'users' },
  { label: 'Settings hub', href: '/settings', hint: 'settings cấu hình' },
  { label: 'Audit log', href: '/audit-log', hint: 'audit log' },
  { label: 'Import JSON', href: '/import', hint: 'import json' },
];

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim().toLowerCase();
  if (!q) return NextResponse.json({ ok: true, groups: [] });

  const [accWhere, empFilter, projFilter, alertCids] = await Promise.all([
    visibleAccountsFilter(session),
    visibleEmployeesFilter(session),
    visibleProjectsFilter(session),
    visibleCidList(session),
  ]);
  const isMgr = await hasWsRole(session, 'MANAGER');
  const taskScopeEmpId = isMgr ? null : await getActiveEmployeeId(session);

  const [accounts, campaigns, employees, projects, tasks, alerts] = await Promise.all([
    prisma.googleAdsAccount.findMany({
      where: { AND: [accWhere, { OR: [{ cid: { contains: q } }, { accountName: { contains: q } }] }] },
      take: 8, select: { cid: true, accountName: true, computedStatus: true },
    }),
    prisma.campaign.findMany({
      where: { campaignName: { contains: q }, ...(Object.keys(accWhere).length ? { account: accWhere } : {}) },
      take: 6, select: { id: true, campaignName: true, status: true, account: { select: { cid: true } } },
    }),
    // go-live-3f X4: search scope employee/project by workspace (leak fix).
    isMgr
      ? prisma.employee.findMany({ where: { AND: [empFilter, { OR: [{ name: { contains: q } }, { email: { contains: q } }] }] }, take: 6, select: { id: true, name: true, email: true, role: true } })
      : Promise.resolve([]),
    prisma.project.findMany({ where: { AND: [projFilter, { OR: [{ name: { contains: q } }, { code: { contains: q } }] }] }, take: 4, select: { id: true, name: true, code: true } }),
    // audit-wave-2 F-26: MANAGER task search now scoped via employee.workspace.
    prisma.task.findMany({
      where: {
        title: { contains: q },
        ...(isMgr
          ? { OR: [{ assignedEmployee: empFilter }, { assignedEmployeeId: null }] }
          : { assignedEmployeeId: taskScopeEmpId ?? -1 }),
      },
      take: 6, select: { id: true, title: true, status: true },
    }),
    // audit-wave-2 F-26: alerts scoped by visible CIDs (null = SYSTEM see all).
    prisma.alert.findMany({
      where: {
        title: { contains: q },
        ...(alertCids ? { relatedCid: { in: alertCids } } : {}),
      },
      take: 4, select: { id: true, title: true, severity: true, relatedCid: true },
    }),
  ]);

  const pageMatches = PAGES.filter((p) => p.label.toLowerCase().includes(q) || p.hint.toLowerCase().includes(q)).slice(0, 5);

  return NextResponse.json({
    ok: true,
    groups: [
      { key: 'pages', label: 'Pages', items: pageMatches.map((p) => ({ label: p.label, sub: p.href, href: p.href, icon: '›' })) },
      { key: 'accounts', label: 'Accounts', items: accounts.map((a) => ({ label: a.accountName || a.cid, sub: a.cid + ' · ' + (a.computedStatus || '?'), href: `/accounts/${a.cid}`, icon: '📁' })) },
      { key: 'campaigns', label: 'Campaigns', items: campaigns.map((c) => ({ label: c.campaignName, sub: c.account.cid + ' · ' + (c.status || '?'), href: `/accounts/${c.account.cid}`, icon: '📈' })) },
      { key: 'employees', label: 'Employees', items: employees.map((e) => ({ label: e.name, sub: e.email + ' · ' + e.role, href: '/employees', icon: '👤' })) },
      { key: 'projects', label: 'Projects', items: projects.map((p) => ({ label: p.name, sub: p.code, href: '/projects', icon: '📦' })) },
      { key: 'tasks', label: 'Tasks', items: tasks.map((t) => ({ label: t.title, sub: t.status, href: '/tasks', icon: '✓' })) },
      { key: 'alerts', label: 'Alerts', items: alerts.map((a) => ({ label: a.title, sub: a.severity + (a.relatedCid ? ' · ' + a.relatedCid : ''), href: a.relatedCid ? `/accounts/${a.relatedCid}` : '/alerts', icon: '🚨' })) },
    ].filter((g) => g.items.length > 0),
  });
}
