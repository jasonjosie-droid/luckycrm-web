import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleAccountsFilter, visibleEmployeesFilter, visibleCidList } from '@/lib/access';
import { getActiveEmployeeId } from '@/lib/employee-context';
import { PAGES } from '@/lib/nav/pages';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// N2c: PAGES gom về '@/lib/nav/pages' (chống drift 7 chỗ vs lib/search.ts —
// PLAN-IA §4.5j-A, luật mẹ second-copy-always-drifts). Bản gõ tay 19 entry
// cũ đã xoá.

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim().toLowerCase();
  if (!q) return NextResponse.json({ ok: true, groups: [] });

  const [accWhere, empFilter, alertCids] = await Promise.all([
    visibleAccountsFilter(session),
    visibleEmployeesFilter(session),
    visibleCidList(session),
  ]);
  const isMgr = await hasWsRole(session, 'LEADER');
  const taskScopeEmpId = isMgr ? null : await getActiveEmployeeId(session);

  const [accounts, campaigns, employees, tasks, alerts] = await Promise.all([
    prisma.googleAdsAccount.findMany({
      where: { AND: [accWhere, { OR: [{ cid: { contains: q } }, { accountName: { contains: q } }] }] },
      take: 8, select: { cid: true, accountName: true, computedStatus: true },
    }),
    prisma.campaign.findMany({
      where: { campaignName: { contains: q }, ...(Object.keys(accWhere).length ? { account: accWhere } : {}) },
      take: 6, select: { id: true, campaignName: true, status: true, account: { select: { cid: true } } },
    }),
    // go-live-3f X4: search scope employee by workspace (leak fix).
    isMgr
      ? prisma.employee.findMany({ where: { AND: [empFilter, { OR: [{ name: { contains: q } }, { email: { contains: q } }] }] }, take: 6, select: { id: true, name: true, email: true, role: true } })
      : Promise.resolve([]),
    // audit-wave-2 F-26: LEADER task search now scoped via employee.workspace.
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

  // IA/Nt-2 V2d: gỡ field `icon` khỏi response — CommandPalette dùng `/api/v2/search`
  // với TYPE_ICON map local (không đọc icon từ response). Legacy dead field từ trước N6.
  return NextResponse.json({
    ok: true,
    groups: [
      { key: 'pages', label: 'Pages', items: pageMatches.map((p) => ({ label: p.label, sub: p.href, href: p.href })) },
      { key: 'accounts', label: 'Accounts', items: accounts.map((a) => ({ label: a.accountName || a.cid, sub: a.cid + ' · ' + (a.computedStatus || '?'), href: `/accounts/${a.cid}` })) },
      { key: 'campaigns', label: 'Campaigns', items: campaigns.map((c) => ({ label: c.campaignName, sub: c.account.cid + ' · ' + (c.status || '?'), href: `/accounts/${c.account.cid}` })) },
      { key: 'employees', label: 'Employees', items: employees.map((e) => ({ label: e.name, sub: e.email + ' · ' + e.role, href: '/employees' })) },
      { key: 'tasks', label: 'Tasks', items: tasks.map((t) => ({ label: t.title, sub: t.status, href: '/employees/tasks' })) },
      { key: 'alerts', label: 'Alerts', items: alerts.map((a) => ({ label: a.title, sub: a.severity + (a.relatedCid ? ' · ' + a.relatedCid : ''), href: a.relatedCid ? `/accounts/${a.relatedCid}` : '/alerts' })) },
    ].filter((g) => g.items.length > 0),
  });
}
