import { prisma } from './db';
import type { Session } from './auth';
import { visibleAccountsFilter, visibleCidList } from './access';
import { getActiveEmployeeId } from './employee-context';
import { latestMetricPerCampaign } from './analytics/campaign-metric-latest';

// P2.b (2026-08-02): all widgets now scope by workspace via visibleAccountsFilter
// (respects SYSTEM bypass). Sentinel `{ id: -1 }` returned by filter for
// no-active-workspace = query returns empty naturally.
export async function fetchWidgetData(widgetId: string, session: Session) {
  switch (widgetId) {
    case 'stat-accounts': {
      const accFilter = await visibleAccountsFilter(session);
      const [total, active, paused, paymentIssue] = await Promise.all([
        prisma.googleAdsAccount.count({ where: accFilter }),
        prisma.googleAdsAccount.count({ where: { AND: [accFilter, { computedStatus: 'ACTIVE' }] } }),
        prisma.googleAdsAccount.count({ where: { AND: [accFilter, { computedStatus: { in: ['PAUSED', 'INACTIVE'] } }] } }),
        prisma.googleAdsAccount.count({ where: { AND: [accFilter, { computedStatus: { in: ['PAYMENT_DUE_SOON', 'PAYMENT_OVERDUE', 'PAYMENT_HOLD'] } }] } }),
      ]);
      return { total, active, paused, paymentIssue };
    }
    case 'stat-alerts-open': {
      const cids = await visibleCidList(session);
      // P2.b.3 (2026-08-02): alerts với relatedCid=null (system-wide) chỉ SYSTEM thấy.
      // Non-SYSTEM scoped chỉ theo CID list của workspace mình.
      const cidFilter = cids ? { relatedCid: { in: cids } } : {};
      const grouped = await prisma.alert.groupBy({
        by: ['severity'], where: { AND: [{ status: 'OPEN' }, cidFilter] }, _count: { _all: true },
      });
      const bySeverity: Record<string, number> = {};
      grouped.forEach((g) => { bySeverity[g.severity] = g._count._all; });
      return { total: grouped.reduce((s, g) => s + g._count._all, 0), bySeverity };
    }
    case 'stat-spend-today': {
      // 🟥 KHỐI S (2026-08-11) — `CampaignDailyMetric.cost/clicks/impressions`
      // là SNAPSHOT LUỸ KẾ ghi LẶP (xem [[campaign-daily-metric-is-snapshot]]).
      // Ca hôm nay `date: today` chỉ 1 dòng/campaign nên helper là no-op ở
      // hiện tại — nhưng ghim latest-per-campaign để nếu tương lai đổi thành
      // multi-day range (ví dụ "spend 24h") không rơi vào bẫy nhân N lần sync.
      const today = new Date().toISOString().slice(0, 10);
      const accFilter = await visibleAccountsFilter(session);
      const rows = await prisma.campaignDailyMetric.findMany({
        where: { AND: [{ date: today }, { campaign: { account: accFilter } }] },
        select: { campaignId: true, date: true, cost: true, clicks: true, impressions: true },
      });
      const latest = latestMetricPerCampaign(rows, (r) => r.campaignId);
      const cost = latest.reduce((s, r) => s + Number(r.cost ?? 0), 0);
      const clicks = latest.reduce((s, r) => s + Number(r.clicks ?? 0), 0);
      const impressions = latest.reduce((s, r) => s + Number(r.impressions ?? 0), 0);
      return { cost, clicks, impressions };
    }
    case 'stat-active-campaigns': {
      const accFilter = await visibleAccountsFilter(session);
      const [total, active] = await Promise.all([
        prisma.campaign.count({ where: { account: accFilter } }),
        prisma.campaign.count({ where: { AND: [{ account: accFilter }, { status: 'ENABLED' }] } }),
      ]);
      return { total, active };
    }
    case 'stat-devices-online': {
      // D464 (Block 2a): ExtensionDevice has NO workspace linkage — it cannot be
      // scoped to a tenant, so a global count is inherently cross-tenant sight.
      // Restricted for everyone (no cross-tenant leak) until a per-workspace device
      // model exists. 🟥 Surfaced to Master (data-model wall · like list-recent-syncs,
      // but SyncLog had cid to scope by; ExtensionDevice has nothing).
      return { total: 0, active: 0, restricted: true };
    }
    case 'chart-spend-7d': {
      // 🟡 NỢ (2026-08-11 khối S) — `CampaignDailyMetric.cost/clicks` là SNAPSHOT
      // LUỸ KẾ ghi LẶP (xem [[campaign-daily-metric-is-snapshot]]). Hệ quả CỤ THỂ
      // ở đây: biểu đồ 7 ngày hiện chi tiêu PHẲNG TUYỆT ĐỐI (mỗi ngày = tổng luỹ
      // kế = giống hệt ngày trước — không phản ánh biến thiên trong ngày). Chưa
      // vá vì cần nguồn "chi phí theo ngày" thực (không có). Nhu cầu Jason 11/08:
      // KHÔNG cần chi tiêu theo từng ngày để scale ⇒ widget này sẽ bị thay thế
      // hoặc chuyển sang trục KỲ THÁNG (AccountStatementPeriod.campaigns[]).
      const dates: string[] = [];
      const now = new Date();
      for (let i = 6; i >= 0; i--) {
        const d = new Date(now); d.setDate(now.getDate() - i);
        dates.push(d.toISOString().slice(0, 10));
      }
      const accFilter = await visibleAccountsFilter(session);
      const metrics = await prisma.campaignDailyMetric.findMany({
        where: { AND: [{ date: { in: dates } }, { campaign: { account: accFilter } }] },
        select: { date: true, cost: true, clicks: true },
      });
      const byDate = new Map<string, { cost: number; clicks: number }>();
      dates.forEach((d) => byDate.set(d, { cost: 0, clicks: 0 }));
      metrics.forEach((m) => {
        const prev = byDate.get(m.date)!;
        byDate.set(m.date, { cost: prev.cost + Number(m.cost ?? 0), clicks: prev.clicks + (m.clicks || 0) });
      });
      return { series: dates.map((d) => ({ date: d, ...byDate.get(d)! })) };
    }
    case 'chart-alerts-severity': {
      const cids = await visibleCidList(session);
      // P2.b.3 (2026-08-02): alerts với relatedCid=null (system-wide) chỉ SYSTEM thấy.
      // Non-SYSTEM scoped chỉ theo CID list của workspace mình.
      const cidFilter = cids ? { relatedCid: { in: cids } } : {};
      const grouped = await prisma.alert.groupBy({
        by: ['severity'], where: cidFilter, _count: { _all: true },
      });
      return { data: ['CRITICAL', 'URGENT', 'HIGH', 'ACTION', 'MEDIUM', 'WATCH', 'LOW', 'INFO'].map((sev) => ({ severity: sev, count: grouped.find((g) => g.severity === sev)?._count._all || 0 })).filter((x) => x.count > 0) };
    }
    case 'list-top-spenders': {
      const since = new Date(); since.setDate(since.getDate() - 30);
      const accFilter = await visibleAccountsFilter(session);
      const grouped = await prisma.campaign.groupBy({
        by: ['accountId'],
        where: { AND: [{ lastUpdatedAt: { gte: since } }, { account: accFilter }] },
        _sum: { cost: true },
        orderBy: { _sum: { cost: 'desc' } },
        take: 5,
      });
      const accounts = await prisma.googleAdsAccount.findMany({
        where: { id: { in: grouped.map((g) => g.accountId) } },
        select: { id: true, cid: true, accountName: true },
      });
      const byId = new Map(accounts.map((a) => [a.id, a]));
      return { items: grouped.map((g) => ({ cid: byId.get(g.accountId)?.cid || '?', name: byId.get(g.accountId)?.accountName || '?', cost: Number(g._sum.cost ?? 0) })) };
    }
    case 'list-recent-alerts': {
      const cids = await visibleCidList(session);
      // P2.b.3 (2026-08-02): alerts với relatedCid=null (system-wide) chỉ SYSTEM thấy.
      // Non-SYSTEM scoped chỉ theo CID list của workspace mình.
      const cidFilter = cids ? { relatedCid: { in: cids } } : {};
      const items = await prisma.alert.findMany({
        where: { AND: [{ status: 'OPEN' }, cidFilter] }, orderBy: { firstSeenAt: 'desc' }, take: 10,
        select: { id: true, title: true, severity: true, relatedCid: true, firstSeenAt: true },
      });
      return { items: items.map((a) => ({ ...a, firstSeenAt: a.firstSeenAt.toISOString() })) };
    }
    case 'list-my-tasks': {
      const empId = await getActiveEmployeeId(session);
      if (!empId) return { items: [] };
      const items = await prisma.task.findMany({
        where: { assignedEmployeeId: empId, status: { in: ['OPEN', 'IN_PROGRESS'] } },
        orderBy: [{ priority: 'desc' }, { dueDate: 'asc' }], take: 10,
        select: { id: true, title: true, status: true, priority: true, dueDate: true },
      });
      return { items: items.map((t) => ({ ...t, dueDate: t.dueDate ?? null })) };
    }
    case 'list-overdue-tasks': {
      // P2.b.3 hotfix: Task model chưa có workspaceId (defer P2.c). MỌI vai —
      // kể cả elevated — chỉ thấy overdue tasks assigned cho CHÍNH MÌNH.
      // 🟥 D464 (Block 2b · residue closure): elevated KHÔNG còn scopeFilter `{}`
      // (thấy toàn bộ task xuyên tenant) — Task unscopeable theo workspace, nên
      // scope theo employee của mình là scope cross-tenant-safe duy nhất. NỢ: một
      // cột workspace cho Task sẽ cho phép admin-elevated thấy task toàn workspace
      // (giống nợ 2a stat-devices-online · RULING 3).
      const empId = await getActiveEmployeeId(session);
      const scopeFilter: Record<string, unknown> = empId ? { assignedEmployeeId: empId } : { id: -1 };
      const items = await prisma.task.findMany({
        where: { AND: [{ status: { in: ['OPEN', 'IN_PROGRESS'] }, dueDate: { lt: new Date() } }, scopeFilter] },
        orderBy: { dueDate: 'asc' }, take: 10,
        include: { assignedEmployee: { select: { name: true } } },
      });
      return { items: items.map((t) => ({ id: t.id, title: t.title, priority: t.priority, dueDate: t.dueDate ?? null, assignee: t.assignedEmployee?.name || null })) };
    }
    case 'list-recent-syncs': {
      // Capability: this widget is elevated-only (Block 2b · logged).
      if (!session.isElevated) return { items: [], restricted: true };
      // D464 (Block 2a): scope to the session's OWN-workspace CIDs — no cross-tenant
      // sync log. SyncLog has no workspaceId column, so scope via visible CIDs
      // (access.ts · membership-validated). Batch rows with cid=null are excluded.
      const cids = await visibleCidList(session);
      const items = await prisma.syncLog.findMany({
        where: { cid: { in: cids ?? [] } },
        orderBy: { startedAt: 'desc' }, take: 10,
        select: { id: true, deviceId: true, cid: true, source: true, status: true, recordsReceived: true, startedAt: true },
      });
      return { items: items.map((s) => ({ ...s, createdAt: s.startedAt.toISOString() })) };
    }
    default: return null;
  }
}
