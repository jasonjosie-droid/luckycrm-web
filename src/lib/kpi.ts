import { prisma } from './db';
import type { Session } from './auth';
import { scopeWorkspaceId } from './ws-scope';

export type EmployeeKpi = {
  employeeId: number;
  name: string;
  accountsCount: number;
  campaignsCount: number;
  totalSpend: number;              // ⚠ Native sum, may mix currency — use for single-currency display only
  totalSpendUsd: number;           // AU2 (2026-08-02) — Wise-frozen USD sum, cross-currency safe
  spendCurrencies: string[];       // AU2 — distinct currencies covered
  isMixedCurrency: boolean;        // AU2 — true if > 1 currency in accounts
  usdCoverage: { total: number; withUsd: number }; // AU2 — how many accounts have USD (Wise ok)
  totalClicks: number;
  totalImpressions: number;
  avgCtr: number;
  tasksTodo: number;
  tasksInProgress: number;
  tasksDone: number;
  tasksOverdue: number;
  goals: Array<{ type: string; targetValue: number; achieved: number; pct: number }>;
};

function num(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === 'number') return v;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

// go-live-3f X4: scope employees by workspace to prevent cross-tenant KPI leak.
// session param optional so cron/system callers pass null (no scope = all).
export async function computeEmployeeKpis(period: string, session?: Session | null): Promise<EmployeeKpi[]> {
  const ws = session ? await scopeWorkspaceId(session) : undefined;
  const employees = await prisma.employee.findMany({
    where: { status: 'ACTIVE', ...(ws === undefined ? {} : { workspaceId: ws }) },
    include: {
      accounts: {
        include: { campaigns: { select: { clicks: true, impressions: true, cost: true } } },
      },
      tasks: { select: { status: true, dueDate: true } },
      goals: { where: { period } },
    },
    orderBy: { name: 'asc' },
  });

  const today = new Date().toISOString().slice(0, 10);

  return employees.map((e) => {
    const campaigns = e.accounts.flatMap((a) => a.campaigns);
    const totalSpend = e.accounts.reduce((s, a) => s + num(a.totalSpendAmount), 0);

    // AU2 (2026-08-02) — USD normalized sum for cross-currency correctness.
    let totalSpendUsd = 0;
    let usdCoverageWith = 0;
    const currencySet = new Set<string>();
    for (const a of e.accounts) {
      if (a.currency) currencySet.add(a.currency);
      if (a.spendTotalUsd != null) {
        totalSpendUsd += num(a.spendTotalUsd);
        usdCoverageWith++;
      }
    }
    const spendCurrencies = [...currencySet];
    const isMixedCurrency = spendCurrencies.length > 1;

    const totalClicks = campaigns.reduce((s, c) => s + (c.clicks || 0), 0);
    const totalImpressions = campaigns.reduce((s, c) => s + (c.impressions || 0), 0);
    const avgCtr = totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0;

    const tasksTodo = e.tasks.filter((t) => t.status === 'TODO').length;
    const tasksInProgress = e.tasks.filter((t) => t.status === 'IN_PROGRESS').length;
    const tasksDone = e.tasks.filter((t) => t.status === 'DONE').length;
    const tasksOverdue = e.tasks.filter((t) =>
      t.status !== 'DONE' && t.status !== 'CANCELED' && t.dueDate && t.dueDate < today,
    ).length;

    const goals = e.goals.map((g) => {
      let achieved = 0;
      // AU2 — SPEND goal compares against USD (goal targetValue expressed in USD).
      // Rationale: mixing KRW + USD + VND native = goal target undefined semantically.
      // USD frozen at sync-upsert is only sane baseline for accounting.
      if (g.type === 'SPEND') achieved = totalSpendUsd;
      else if (g.type === 'CLICKS') achieved = totalClicks;
      else if (g.type === 'CTR') achieved = avgCtr;
      else if (g.type === 'TASKS') achieved = tasksDone;
      const target = num(g.targetValue);
      const pct = target > 0 ? Math.min(200, (achieved / target) * 100) : 0;
      return { type: g.type, targetValue: target, achieved, pct };
    });

    return {
      employeeId: e.id, name: e.name,
      accountsCount: e.accounts.length,
      campaignsCount: campaigns.length,
      totalSpend, totalSpendUsd, spendCurrencies, isMixedCurrency,
      usdCoverage: { total: e.accounts.length, withUsd: usdCoverageWith },
      totalClicks, totalImpressions, avgCtr,
      tasksTodo, tasksInProgress, tasksDone, tasksOverdue,
      goals,
    };
  });
}
