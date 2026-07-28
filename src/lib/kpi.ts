import { prisma } from './db';

export type EmployeeKpi = {
  employeeId: number;
  name: string;
  accountsCount: number;
  campaignsCount: number;
  totalSpend: number;
  totalClicks: number;
  totalImpressions: number;
  avgCtr: number;
  tasksTodo: number;
  tasksInProgress: number;
  tasksDone: number;
  tasksOverdue: number;
  goals: Array<{ type: string; targetValue: number; achieved: number; pct: number }>;
};

export async function computeEmployeeKpis(period: string): Promise<EmployeeKpi[]> {
  const employees = await prisma.employee.findMany({
    where: { status: 'ACTIVE' },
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
    const totalSpend = e.accounts.reduce((s, a) => s + (a.totalSpendAmount || 0), 0);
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
      if (g.type === 'SPEND') achieved = totalSpend;
      else if (g.type === 'CLICKS') achieved = totalClicks;
      else if (g.type === 'CTR') achieved = avgCtr;
      else if (g.type === 'TASKS') achieved = tasksDone;
      const pct = g.targetValue > 0 ? Math.min(200, (achieved / g.targetValue) * 100) : 0;
      return { type: g.type, targetValue: g.targetValue, achieved, pct };
    });

    return {
      employeeId: e.id, name: e.name,
      accountsCount: e.accounts.length,
      campaignsCount: campaigns.length,
      totalSpend, totalClicks, totalImpressions, avgCtr,
      tasksTodo, tasksInProgress, tasksDone, tasksOverdue,
      goals,
    };
  });
}
