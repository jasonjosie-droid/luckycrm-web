import { prisma } from './db';
import type { Session } from './auth';

export async function fetchWidgetData(widgetId: string, session: Session) {
  switch (widgetId) {
    case 'stat-accounts': {
      const [total, active, paused, paymentIssue] = await Promise.all([
        prisma.googleAdsAccount.count(),
        prisma.googleAdsAccount.count({ where: { computedStatus: 'ACTIVE' } }),
        prisma.googleAdsAccount.count({ where: { computedStatus: { in: ['PAUSED', 'INACTIVE'] } } }),
        prisma.googleAdsAccount.count({ where: { computedStatus: { in: ['PAYMENT_DUE_SOON', 'PAYMENT_OVERDUE', 'PAYMENT_HOLD'] } } }),
      ]);
      return { total, active, paused, paymentIssue };
    }
    case 'stat-alerts-open': {
      const grouped = await prisma.alert.groupBy({
        by: ['severity'], where: { status: 'OPEN' }, _count: { _all: true },
      });
      const bySeverity: Record<string, number> = {};
      grouped.forEach((g) => { bySeverity[g.severity] = g._count._all; });
      return { total: grouped.reduce((s, g) => s + g._count._all, 0), bySeverity };
    }
    case 'stat-spend-today': {
      const today = new Date().toISOString().slice(0, 10);
      const agg = await prisma.campaignDailyMetric.aggregate({
        where: { date: today }, _sum: { cost: true, clicks: true, impressions: true },
      });
      return { cost: agg._sum.cost || 0, clicks: agg._sum.clicks || 0, impressions: agg._sum.impressions || 0 };
    }
    case 'stat-active-campaigns': {
      const [total, active] = await Promise.all([
        prisma.campaign.count(),
        prisma.campaign.count({ where: { status: 'ENABLED' } }),
      ]);
      return { total, active };
    }
    case 'stat-devices-online': {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const [total, active] = await Promise.all([
        prisma.extensionDevice.count(),
        prisma.extensionDevice.count({ where: { lastSeenAt: { gte: since } } }),
      ]);
      return { total, active };
    }
    case 'chart-spend-7d': {
      const dates: string[] = [];
      const now = new Date();
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now); d.setDate(now.getDate() - i);
        dates.push(d.toISOString().slice(0, 10));
      }
      const metrics = await prisma.campaignDailyMetric.findMany({
        where: { date: { in: dates } },
        select: { date: true, cost: true, clicks: true },
      });
      const byDate = new Map<string, { cost: number; clicks: number }>();
      dates.forEach((d) => byDate.set(d, { cost: 0, clicks: 0 }));
      metrics.forEach((m) => {
        const prev = byDate.get(m.date)!;
        byDate.set(m.date, { cost: prev.cost + (m.cost || 0), clicks: prev.clicks + (m.clicks || 0) });
      });
      return { series: dates.map((d) => ({ date: d, ...byDate.get(d)! })) };
    }
    case 'chart-alerts-severity': {
      const grouped = await prisma.alert.groupBy({
        by: ['severity'], _count: { _all: true },
      });
      return { data: ['CRITICAL', 'URGENT', 'HIGH', 'ACTION', 'MEDIUM', 'WATCH', 'LOW', 'INFO'].map((sev) => ({ severity: sev, count: grouped.find((g) => g.severity === sev)?._count._all || 0 })).filter((x) => x.count > 0) };
    }
    case 'list-top-spenders': {
      const since = new Date(); since.setDate(since.getDate() - 30);
      const grouped = await prisma.campaign.groupBy({
        by: ['accountId'],
        where: { lastUpdatedAt: { gte: since } },
        _sum: { cost: true },
        orderBy: { _sum: { cost: 'desc' } },
        take: 5,
      });
      const accounts = await prisma.googleAdsAccount.findMany({
        where: { id: { in: grouped.map((g) => g.accountId) } },
        select: { id: true, cid: true, accountName: true },
      });
      const byId = new Map(accounts.map((a) => [a.id, a]));
      return { items: grouped.map((g) => ({ cid: byId.get(g.accountId)?.cid || '?', name: byId.get(g.accountId)?.accountName || '?', cost: g._sum.cost || 0 })) };
    }
    case 'list-recent-alerts': {
      const items = await prisma.alert.findMany({
        where: { status: 'OPEN' }, orderBy: { firstSeenAt: 'desc' }, take: 10,
        select: { id: true, title: true, severity: true, relatedCid: true, firstSeenAt: true },
      });
      return { items: items.map((a) => ({ ...a, firstSeenAt: a.firstSeenAt.toISOString() })) };
    }
    case 'list-my-tasks': {
      if (!session.employeeId) return { items: [] };
      const items = await prisma.task.findMany({
        where: { assignedEmployeeId: session.employeeId, status: { in: ['OPEN', 'IN_PROGRESS'] } },
        orderBy: [{ priority: 'desc' }, { dueDate: 'asc' }], take: 10,
        select: { id: true, title: true, status: true, priority: true, dueDate: true },
      });
      return { items: items.map((t) => ({ ...t, dueDate: t.dueDate?.toISOString() || null })) };
    }
    case 'list-overdue-tasks': {
      const items = await prisma.task.findMany({
        where: { status: { in: ['OPEN', 'IN_PROGRESS'] }, dueDate: { lt: new Date() } },
        orderBy: { dueDate: 'asc' }, take: 10,
        include: { assignedEmployee: { select: { name: true } } },
      });
      return { items: items.map((t) => ({ id: t.id, title: t.title, priority: t.priority, dueDate: t.dueDate?.toISOString() || null, assignee: t.assignedEmployee?.name || null })) };
    }
    case 'list-recent-syncs': {
      const items = await prisma.syncLog.findMany({
        orderBy: { createdAt: 'desc' }, take: 10,
        select: { id: true, deviceId: true, cid: true, source: true, status: true, recordsReceived: true, createdAt: true },
      });
      return { items: items.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() })) };
    }
    default: return null;
  }
}
