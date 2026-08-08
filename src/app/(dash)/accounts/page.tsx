import Link from 'next/link';
import { prisma } from '@/lib/db';
import { requireSession, canWrite, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleAccountsFilter, visibleEmployeesFilter, visibleProjectsFilter } from '@/lib/access';
import { withWorkspaceScope } from '@/lib/ws-scope';
import { serialize } from '@/lib/prisma-serialized';
import AccountsFilter from './AccountsFilter';
import AccountsTableClient from './AccountsTableClient';

export const dynamic = 'force-dynamic';

const STATUS_OPTIONS = ['OK', 'PAYMENT_DUE_SOON', 'PAYMENT_ISSUE', 'SUSPENDED', 'CANCELLED', 'LIMITED', 'NO_DATA', 'SYNC_ERROR'];

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; project?: string; employee?: string; country?: string; type?: string; hideZero?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const baseWhere = await visibleAccountsFilter(session);

  const where = {
    ...baseWhere,
    ...(sp.q ? { OR: [{ cid: { contains: sp.q } }, { accountName: { contains: sp.q } }] } : {}),
    ...(sp.status ? { computedStatus: sp.status } : {}),
    ...(sp.project ? { projectId: Number(sp.project) } : {}),
    ...(sp.employee ? { assignedEmployeeId: Number(sp.employee) } : {}),
    ...(sp.country ? { country: sp.country } : {}),
    ...(sp.type === 'mcc' ? { isManager: true } : sp.type === 'standard' ? { isManager: false } : {}),
    ...(sp.hideZero === '1' ? {
      NOT: {
        OR: [
          { spendTotal: { gt: 0 } },
          { campaignsCost: { gt: 0 } },
          { totalSpendAmount: { gt: 0 } },
        ],
      },
    } : {}),
  };

  // go-live-3f X4: explicit filter (ALS extension unreliable across Next.js prod bundles,
  // per P-B.3 lesson). Dropdowns project/employee scope by active workspace.
  const [projFilter, empFilter] = await Promise.all([visibleProjectsFilter(session), visibleEmployeesFilter(session)]);
  const [accounts, projects, employees, statusCounts, countryRows] = await withWorkspaceScope(session, () => Promise.all([
    prisma.googleAdsAccount.findMany({
      where, orderBy: { updatedAt: 'desc' },
      include: { loginEmail: { select: { loginEmail: true } }, project: { select: { name: true } }, assignedEmployee: { select: { name: true } }, _count: { select: { campaigns: true } } },
    }),
    prisma.project.findMany({ where: { AND: [projFilter, { status: 'ACTIVE' }] }, select: { id: true, name: true, code: true }, orderBy: { code: 'asc' } }),
    prisma.employee.findMany({ where: { AND: [empFilter, { status: 'ACTIVE' }] }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.googleAdsAccount.groupBy({ by: ['computedStatus'], _count: true, where: baseWhere }),
    prisma.googleAdsAccount.groupBy({ by: ['country'], _count: true, where: { ...baseWhere, country: { not: null } }, orderBy: { _count: { country: 'desc' } } }),
  ]));
  const countries = countryRows.map((r) => r.country).filter((c): c is string => !!c);

  const counts = Object.fromEntries(statusCounts.map((s) => [s.computedStatus || 'NO_DATA', s._count])) as Record<string, number>;
  const total = Object.values(counts).reduce((s, n) => s + n, 0);

  const qs = new URLSearchParams(sp as Record<string, string>).toString();

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Accounts</h1>
      <p className="muted text-sm mb-4">Quản lý CID, billing, threshold, payment. {total} tài khoản trong phạm vi quyền của bạn.</p>

      <div className="grid grid-cols-4 md:grid-cols-8 gap-2 mb-4">
        {STATUS_OPTIONS.map((s) => (
          <Link key={s} href={`/accounts?status=${s}`} className="card px-3 py-2 text-center hover:opacity-90" style={{ borderColor: sp.status === s ? 'var(--ink)' : undefined }}>
            <div className="text-xl font-bold font-mono" style={{ color: ['SUSPENDED', 'CANCELLED', 'PAYMENT_ISSUE', 'LIMITED', 'PAYMENT_DUE_SOON', 'SYNC_ERROR'].includes(s) ? 'var(--badge-bad-bg)' : (s === 'OK' ? 'var(--badge-good-bg)' : 'var(--text-secondary)') }}>{counts[s] || 0}</div>
            <div className="text-xs muted">{s.replace(/_/g, ' ')}</div>
          </Link>
        ))}
      </div>

      <AccountsFilter projects={projects} employees={employees} countries={countries} sp={sp} />

      <div className="mt-4">
        <AccountsTableClient
          rows={serialize(accounts.map((a) => ({
            ...a,
            lastSyncAt: a.lastSyncAt ? a.lastSyncAt.toISOString() : null,
          })))}
          projects={projects}
          employees={employees}
          canWrite={await hasWsRole(session, 'MEMBER')}
          canDelete={await hasWsRole(session, 'ADMIN')}
          queryString={qs}
        />
      </div>

    </div>
  );
}
