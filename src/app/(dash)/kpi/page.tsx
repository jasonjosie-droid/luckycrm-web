import { prisma } from '@/lib/db';
import { requireSession, hasAtLeast , hasWsRole } from '@/lib/auth';
import { visibleEmployeesFilter } from '@/lib/access';
import { getActiveEmployeeId } from '@/lib/employee-context';
import { computeEmployeeKpis } from '@/lib/kpi';
import { fmtMoney, fmtNumber, fmtPct } from '@/lib/format';
import GoalsClient from './GoalsClient';

export const dynamic = 'force-dynamic';

function currentPeriod() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default async function KpiPage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const session = await requireSession();
  const sp = await searchParams;
  const period = sp.period && /^\d{4}-\d{2}$/.test(sp.period) ? sp.period : currentPeriod();
  const isManager = await hasWsRole(session, 'LEADER');

  const empFilter = await visibleEmployeesFilter(session);
  const [kpis, employees] = await Promise.all([
    computeEmployeeKpis(period, session),
    prisma.employee.findMany({ where: { AND: [empFilter, { status: 'ACTIVE' }] }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);

  const myEmployeeId = isManager ? null : await getActiveEmployeeId(session);
  const filtered = isManager ? kpis : kpis.filter((k) => k.employeeId === myEmployeeId);

  return (
    <div>
      <h1 className="text-2xl font-strong mb-1">KPI</h1>
      <p className="muted text-sm mb-4">Tổng hợp performance per employee — period {period}. {isManager ? 'Bạn thấy mọi nhân sự.' : 'Bạn chỉ thấy KPI của mình.'}</p>

      <form method="GET" className="card p-3 mb-4 flex gap-2 items-center">
        <span className="text-xs muted">Period (YYYY-MM):</span>
        <input className="lp-input" name="period" defaultValue={period} pattern="\d{4}-\d{2}" style={{ width: 120 }} />
        <button className="lp-btn lp-btn-primary">Xem</button>
      </form>

      <div className="card overflow-hidden mb-4">
        <table className="lp-table">
          <thead>
            <tr><th>Employee</th><th>Accounts</th><th>Campaigns</th><th>Total spend</th><th>Clicks</th><th>Impr.</th><th>Avg CTR</th><th>Tasks TODO</th><th>In progress</th><th>Done</th><th>Overdue</th><th>Goals</th></tr>
          </thead>
          <tbody>
            {filtered.map((k) => (
              <tr key={k.employeeId}>
                <td className="font-medium">{k.name}</td>
                <td className="font-mono text-center">{k.accountsCount}</td>
                <td className="font-mono text-center">{k.campaignsCount}</td>
                {/* AU2 (2026-08-02): if mixed currency show USD as primary + native as sub. Single currency → native only. */}
                <td className="font-mono">
                  {k.isMixedCurrency ? (
                    <div>
                      <div>{fmtMoney(k.totalSpendUsd, 'USD')}</div>
                      <div className="text-xs muted" title={`Native mixed: ${k.spendCurrencies.join(', ')} · ${k.usdCoverage.withUsd}/${k.usdCoverage.total} accounts có USD rate`}>
                        {k.spendCurrencies.length}cur · {k.usdCoverage.withUsd}/{k.usdCoverage.total} USD ok
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div>{fmtMoney(k.totalSpend, k.spendCurrencies[0] || null)}</div>
                      {k.totalSpendUsd > 0 && <div className="text-xs muted">≈ {fmtMoney(k.totalSpendUsd, 'USD')}</div>}
                    </div>
                  )}
                </td>
                <td className="font-mono">{fmtNumber(k.totalClicks)}</td>
                <td className="font-mono">{fmtNumber(k.totalImpressions)}</td>
                <td className="font-mono">{fmtPct(k.avgCtr)}</td>
                <td className="text-center text-xs" style={{ color: 'var(--data-neg)' }}>{k.tasksTodo}</td>
                <td className="text-center text-xs">{k.tasksInProgress}</td>
                <td className="text-center text-xs" style={{ color: 'var(--data-pos)' }}>{k.tasksDone}</td>
                <td className="text-center text-xs font-strong" style={{ color: k.tasksOverdue ? 'var(--badge-bad-bg)' : 'var(--text-secondary)' }}>{k.tasksOverdue}</td>
                <td style={{ minWidth: 240 }}>
                  {k.goals.length === 0 ? <span className="text-xs muted">—</span> : (
                    <div className="space-y-1">
                      {k.goals.map((g, i) => (
                        <div key={i}>
                          <div className="flex justify-between text-xs">
                            <span className="muted">{g.type}</span>
                            <span className="font-mono">{fmtNumber(g.achieved)} / {fmtNumber(g.targetValue)}</span>
                          </div>
                          <div style={{ height: 4, background: 'var(--border-decorative)', borderRadius: 'var(--radius-selector)', overflow: 'hidden' }}>
                            <div style={{ width: Math.min(100, g.pct) + '%', height: '100%', background: g.pct >= 100 ? 'var(--badge-good-bg)' : (g.pct >= 70 ? 'var(--text-primary)' : 'var(--badge-bad-bg)') }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={12} className="text-center muted py-8">Không có data.</td></tr>}
          </tbody>
        </table>
      </div>

      {isManager && <GoalsClient employees={employees} period={period} />}
    </div>
  );
}
