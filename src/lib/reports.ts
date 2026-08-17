import { prisma } from './db';
import { sendEmail, emailConfigured, emailShell, EMAIL_PALETTE } from './email';
import { dispatchAlertTelegram } from './telegram';
import { notifyUser } from './notifications';
import { log } from './logger';
import { latestMetricPerCampaign } from './analytics/campaign-metric-latest';

export type ReportKind = 'DAILY_SUMMARY' | 'WEEKLY_SUMMARY' | 'MONTHLY_SUMMARY';

type Snapshot = {
  kind: ReportKind;
  period: { from: string; to: string };
  accounts: { total: number; ok: number; warning: number; issue: number; suspended: number };
  spend: { total: number; vsPrev: number };
  alerts: { open: number; resolved: number };
  campaigns: { active: number; paused: number };
  topSpenders: Array<{ cid: string; name: string | null; cost: number; currency: string | null; costUsd: number | null }>;
  topAlerts: Array<{ type: string; severity: string; title: string; cid: string | null }>;
  tasksOverdue: Array<{ id: number; title: string; employee: string | null; dueDate: string | null }>;
};

function rangeFor(kind: ReportKind): { from: Date; to: Date; prevFrom: Date; prevTo: Date } {
  const to = new Date();
  const from = new Date(to);
  if (kind === 'DAILY_SUMMARY') from.setDate(to.getDate() - 1);
  else if (kind === 'WEEKLY_SUMMARY') from.setDate(to.getDate() - 7);
  else from.setMonth(to.getMonth() - 1);
  const prevTo = new Date(from);
  const prevFrom = new Date(from);
  if (kind === 'DAILY_SUMMARY') prevFrom.setDate(prevFrom.getDate() - 1);
  else if (kind === 'WEEKLY_SUMMARY') prevFrom.setDate(prevFrom.getDate() - 7);
  else prevFrom.setMonth(prevFrom.getMonth() - 1);
  return { from, to, prevFrom, prevTo };
}

export async function buildSnapshot(kind: ReportKind): Promise<Snapshot> {
  const { from, to, prevFrom, prevTo } = rangeFor(kind);
  const fromStr = from.toISOString().slice(0, 10);
  const toStr = to.toISOString().slice(0, 10);
  const prevFromStr = prevFrom.toISOString().slice(0, 10);
  const prevToStr = prevTo.toISOString().slice(0, 10);

  // 🟥 KHỐI S (2026-08-11) — `CampaignDailyMetric.cost/clicks/impressions` là
  // SNAPSHOT LUỸ KẾ ghi LẶP (xem [[campaign-daily-metric-is-snapshot]]).
  // Thay `_sum` bằng findMany + latest-per-campaign helper, rồi reduce ở JS.
  // Cùng khoảng ngày: mỗi campaign chỉ đóng góp 1 dòng cuối (tổng luỹ kế thật),
  // KHÔNG nhân số lần sync như bản _sum trực tiếp.
  const [accounts, alerts, metricRowsRaw, prevMetricRowsRaw, campaignsStats, topAlerts, overdueTasks] = await Promise.all([
    prisma.googleAdsAccount.findMany({ select: { cid: true, accountName: true, computedStatus: true, currency: true, totalSpendAmount: true, spendTotalUsd: true } }),
    prisma.alert.findMany({ where: { OR: [{ status: 'OPEN' }, { resolvedAt: { gte: from, lte: to } }] }, select: { status: true, type: true, severity: true, title: true, relatedCid: true } }),
    prisma.campaignDailyMetric.findMany({ where: { date: { gte: fromStr, lte: toStr } }, select: { campaignId: true, date: true, cost: true, clicks: true, impressions: true } }),
    prisma.campaignDailyMetric.findMany({ where: { date: { gte: prevFromStr, lte: prevToStr } }, select: { campaignId: true, date: true, cost: true } }),
    prisma.campaign.groupBy({ by: ['status'], _count: true }),
    prisma.alert.findMany({ where: { status: 'OPEN' }, orderBy: [{ severity: 'desc' }, { firstSeenAt: 'desc' }], take: 5, select: { type: true, severity: true, title: true, relatedCid: true } }),
    prisma.task.findMany({
      where: { status: { notIn: ['DONE', 'CANCELED'] }, dueDate: { lt: toStr } },
      include: { assignedEmployee: { select: { name: true } } },
      orderBy: { dueDate: 'asc' },
      take: 10,
    }),
  ]);
  const metricRows = latestMetricPerCampaign(metricRowsRaw, (r) => r.campaignId);
  const prevMetricRows = latestMetricPerCampaign(prevMetricRowsRaw, (r) => r.campaignId);
  const metrics = {
    cost: metricRows.reduce((s, r) => s + Number(r.cost ?? 0), 0),
    clicks: metricRows.reduce((s, r) => s + Number(r.clicks ?? 0), 0),
    impressions: metricRows.reduce((s, r) => s + Number(r.impressions ?? 0), 0),
  };
  const prevMetrics = {
    cost: prevMetricRows.reduce((s, r) => s + Number(r.cost ?? 0), 0),
  };

  const statusBuckets = accounts.reduce(
    (m, a) => {
      const c = a.computedStatus || 'NO_DATA';
      if (c === 'OK') m.ok++;
      // CANON §4c · 2026-08-06: CANCELLED được đếm chung bucket "không hoạt động"
      // để tổng số card `suspended` không hụt so với trước khi tách nhãn.
      // C9 (2026-08-06): DEACTIVE cùng nghiệp vụ chờ hoàn tiền → đếm chung bucket.
      else if (c === 'SUSPENDED' || c === 'CANCELLED' || c === 'DEACTIVE' || c === 'LIMITED') m.suspended++;
      else if (c === 'PAYMENT_ISSUE' || c === 'PAYMENT_DUE_SOON') m.issue++;
      else m.warning++;
      return m;
    },
    { ok: 0, warning: 0, issue: 0, suspended: 0 },
  );

  const totalSpend = Number(metrics.cost ?? 0);
  const prevSpend = Number(prevMetrics.cost ?? 0);
  const vsPrev = prevSpend > 0 ? ((totalSpend - prevSpend) / prevSpend) * 100 : 0;

  // AU2 (2026-08-02) — sort by USD (cross-currency safe). Native display kept per row.
  // Accounts without USD (Wise not synced) fall to bottom via 0 sort key but still eligible.
  const nn = (v: unknown) => (v == null ? 0 : Number(v));
  const topSpenders = [...accounts]
    .filter((a) => nn(a.totalSpendAmount) > 0 || nn(a.spendTotalUsd) > 0)
    .sort((a, b) => nn(b.spendTotalUsd) - nn(a.spendTotalUsd))
    .slice(0, 5)
    .map((a) => ({
      cid: a.cid,
      name: a.accountName,
      cost: nn(a.totalSpendAmount),
      currency: a.currency,
      costUsd: a.spendTotalUsd != null ? nn(a.spendTotalUsd) : null,
    }));

  return {
    kind,
    period: { from: fromStr, to: toStr },
    accounts: { total: accounts.length, ...statusBuckets },
    spend: { total: totalSpend, vsPrev },
    alerts: {
      open: alerts.filter((a) => a.status === 'OPEN').length,
      resolved: alerts.filter((a) => a.status !== 'OPEN').length,
    },
    campaigns: {
      active: campaignsStats.find((s) => s.status === 'ENABLED')?._count || 0,
      paused: campaignsStats.find((s) => s.status === 'PAUSED')?._count || 0,
    },
    topSpenders,
    topAlerts: topAlerts.map((a) => ({ type: a.type, severity: a.severity, title: a.title, cid: a.relatedCid })),
    tasksOverdue: overdueTasks.map((t) => ({ id: t.id, title: t.title, employee: t.assignedEmployee?.name || null, dueDate: t.dueDate })),
  };
}

function fmt(n: number): string { return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n); }

export function renderEmailHtml(s: Snapshot, name: string): string {
  const P = EMAIL_PALETTE;
  const label = s.kind === 'DAILY_SUMMARY' ? 'Daily' : s.kind === 'WEEKLY_SUMMARY' ? 'Weekly' : 'Monthly';
  const trend = s.spend.vsPrev > 0 ? `↑ ${s.spend.vsPrev.toFixed(1)}%` : s.spend.vsPrev < 0 ? `↓ ${Math.abs(s.spend.vsPrev).toFixed(1)}%` : '→ 0%';
  const trendColor = s.spend.vsPrev > 0 ? P.bad : s.spend.vsPrev < 0 ? P.accent : P.textSecondary;
  const alertColor = s.alerts.open > 0 ? P.bad : P.accent;
  const base = process.env.APP_BASE_URL || 'http://localhost:3000';

  // D123 (17/08) — 3 ô số liệu xếp bằng <table>, KHÔNG display:flex (Outlook Windows
  // engine Word không hiểu flex/grid ⇒ vỡ bố cục).
  const statCell = (heading: string, value: string, sub: string, valueColor: string) => `
    <td style="width:33.33%;padding:6px;vertical-align:top">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${P.surfaceSunken};border:1px solid ${P.border};border-radius:8px">
        <tr><td style="padding:14px">
          <div style="font-size:11px;color:${P.textSecondary};text-transform:uppercase;letter-spacing:0.3px">${heading}</div>
          <div style="font-size:24px;font-weight:700;font-family:ui-monospace,SFMono-Regular,monospace;color:${valueColor};margin-top:4px">${value}</div>
          <div style="font-size:11px;color:${P.textSecondary};margin-top:4px">${sub}</div>
        </td></tr>
      </table>
    </td>`;

  const statTable = `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px -6px 0;border-collapse:separate">
      <tr>
        ${statCell('Accounts', String(s.accounts.total), `${s.accounts.ok} OK · ${s.accounts.issue} issue · ${s.accounts.suspended} suspended`, P.textPrimary)}
        ${statCell(`Spend (${label.toLowerCase()})`, fmt(s.spend.total), `<span style="color:${trendColor};font-weight:600">${trend}</span> vs trước`, P.textPrimary)}
        ${statCell('Alerts', String(s.alerts.open), `open · ${s.alerts.resolved} resolved kỳ này`, alertColor)}
      </tr>
    </table>`;

  const sectionTitle = (title: string, color: string) => `<div style="font-size:12px;text-transform:uppercase;color:${color};letter-spacing:0.3px;font-weight:700;margin-top:28px">${title}</div>`;

  const topSpendersHtml = s.topSpenders.length > 0 ? `
    ${sectionTitle('Top 5 spenders', P.textSecondary)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-size:13px;margin-top:8px">
      ${s.topSpenders.map((t, i) => `<tr><td style="padding:8px 0;border-bottom:1px dashed ${P.border}">${i + 1}. <a href="${base}/accounts/${t.cid}" style="color:${P.textPrimary};text-decoration:none;font-weight:600">${escape(t.name || t.cid)}</a><div style="font-size:11px;color:${P.textSecondary};font-family:ui-monospace,SFMono-Regular,monospace">${t.cid}</div></td><td style="text-align:right;font-family:ui-monospace,SFMono-Regular,monospace;font-weight:600;border-bottom:1px dashed ${P.border};padding:8px 0;color:${P.textPrimary}">${fmt(t.cost)} ${t.currency || ''}${t.costUsd != null ? `<div style="font-size:11px;color:${P.textSecondary};font-weight:400">≈ ${fmt(t.costUsd)} USD</div>` : ''}</td></tr>`).join('')}
    </table>` : '';

  const topAlertsHtml = s.topAlerts.length > 0 ? `
    ${sectionTitle('Open alerts gần nhất', P.textSecondary)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-size:13px;margin-top:8px">
      ${s.topAlerts.map((a) => `<tr><td style="padding:8px 0;border-bottom:1px dashed ${P.border}"><span style="font-size:10px;font-weight:700;color:${a.severity === 'CRITICAL' || a.severity === 'HIGH' ? P.bad : P.textSecondary};letter-spacing:0.3px">${a.severity}</span> <span style="color:${P.textPrimary}">${escape(a.title)}</span><div style="font-size:11px;color:${P.textSecondary}">${escape(a.type)}${a.cid ? ' · ' + escape(a.cid) : ''}</div></td></tr>`).join('')}
    </table>` : '';

  const tasksHtml = s.tasksOverdue.length > 0 ? `
    ${sectionTitle('Task quá hạn', P.bad)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;font-size:13px;margin-top:8px">
      ${s.tasksOverdue.map((t) => `<tr><td style="padding:8px 0;border-bottom:1px dashed ${P.border}"><span style="color:${P.textPrimary}">${escape(t.title)}</span><div style="font-size:11px;color:${P.textSecondary}">${escape(t.employee || 'unassigned')} · due ${t.dueDate || '?'}</div></td></tr>`).join('')}
    </table>` : '';

  const bodyHtml = `
    ${statTable}
    ${topSpendersHtml}
    ${topAlertsHtml}
    ${tasksHtml}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px">
      <tr><td align="center">
        <a href="${escape(base)}/dashboard" style="display:inline-block;padding:11px 20px;background:${P.accent};color:${P.surfacePanel};text-decoration:none;border-radius:6px;font-weight:600;font-size:13px">Mở Dashboard</a>
      </td></tr>
    </table>`;

  return emailShell({
    eyebrow: `${label} Summary · ${s.period.from} → ${s.period.to}`,
    heading: escape(name),
    bodyHtml,
    footerHtml: `Lucky CRM scheduled report · ${new Date().toISOString()}`,
  });
}

export function renderTelegramText(s: Snapshot, name: string): string {
  const label = s.kind === 'DAILY_SUMMARY' ? '📊 Daily' : s.kind === 'WEEKLY_SUMMARY' ? '📈 Weekly' : '📅 Monthly';
  const trend = s.spend.vsPrev > 0 ? `↑ ${s.spend.vsPrev.toFixed(1)}%` : s.spend.vsPrev < 0 ? `↓ ${Math.abs(s.spend.vsPrev).toFixed(1)}%` : '→ 0%';
  const lines = [
    `<b>${label} Summary — ${escape(name)}</b>`,
    `<i>${s.period.from} → ${s.period.to}</i>`,
    '',
    `<b>Accounts:</b> ${s.accounts.total} (${s.accounts.ok} OK · ${s.accounts.issue} issue · ${s.accounts.suspended} suspended)`,
    `<b>Spend:</b> ${fmt(s.spend.total)} (${trend} vs prev)`,
    `<b>Alerts:</b> ${s.alerts.open} open · ${s.alerts.resolved} resolved`,
  ];
  if (s.topSpenders.length > 0) {
    lines.push('', '<b>Top spenders:</b>');
    s.topSpenders.slice(0, 3).forEach((t, i) => lines.push(`${i + 1}. <code>${t.cid}</code> · ${fmt(t.cost)} ${t.currency || ''}${t.costUsd != null ? ` (≈ ${fmt(t.costUsd)} USD)` : ''}`));
  }
  if (s.tasksOverdue.length > 0) lines.push('', `⚠️ ${s.tasksOverdue.length} task quá hạn`);
  return lines.join('\n');
}

function escape(s: string): string {
  return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] || c));
}

export type ChannelResult = { emailsSent: number; telegramSent: number; inappSent: number; errors: string[] };

export async function runReport(reportId: number): Promise<{ ok: boolean; result?: ChannelResult; error?: string }> {
  const startedAt = Date.now();
  const report = await prisma.scheduledReport.findUnique({ where: { id: reportId } });
  if (!report) return { ok: false, error: 'not-found' };
  if (!report.enabled) return { ok: false, error: 'disabled' };

  const kind = report.kind as ReportKind;
  const channels: string[] = JSON.parse(report.channels || '[]');
  const recipients = JSON.parse(report.recipients || '{}') as { userIds?: number[]; extraEmails?: string[]; telegramConfigIds?: number[] };

  const result: ChannelResult = { emailsSent: 0, telegramSent: 0, inappSent: 0, errors: [] };
  let snapshot: Snapshot;
  try {
    snapshot = await buildSnapshot(kind);
  } catch (err) {
    const msg = String((err as Error).message || err);
    await prisma.reportRun.create({ data: { reportId, reportName: report.name, kind, status: 'ERROR', durationMs: Date.now() - startedAt, errorMessage: msg } });
    await prisma.scheduledReport.update({ where: { id: report.id }, data: { lastRunAt: new Date(), lastRunStatus: 'ERROR', lastRunError: msg } });
    return { ok: false, error: msg };
  }

  const html = renderEmailHtml(snapshot, report.name);
  const tgText = renderTelegramText(snapshot, report.name);
  const subj = `[Lucky CRM] ${report.name} · ${snapshot.period.from} → ${snapshot.period.to}`;

  if (channels.includes('email') && emailConfigured()) {
    const emails = new Set<string>(recipients.extraEmails || []);
    if (recipients.userIds?.length) {
      const users = await prisma.user.findMany({ where: { id: { in: recipients.userIds }, status: 'ACTIVE' }, select: { email: true, emailNotifications: true } });
      users.forEach((u) => { if (u.emailNotifications && u.email) emails.add(u.email); });
    }
    for (const to of emails) {
      const r = await sendEmail({ to, subject: subj, html });
      if (r.ok) result.emailsSent++;
      else result.errors.push(`email ${to}: ${r.error}`);
    }
  }

  if (channels.includes('telegram')) {
    const configs = recipients.telegramConfigIds?.length
      ? await prisma.telegramConfig.findMany({ where: { id: { in: recipients.telegramConfigIds }, enabled: true } })
      : await prisma.telegramConfig.findMany({ where: { enabled: true, kind: 'DEFAULT' } });
    for (const c of configs) {
      try {
        await dispatchAlertTelegram({ id: -1, type: kind, severity: 'INFO', title: subj, message: tgText, relatedCid: null });
        result.telegramSent++;
      } catch (err) {
        result.errors.push(`telegram ${c.chatId}: ${(err as Error).message}`);
      }
    }
  }

  if (channels.includes('inapp') && recipients.userIds?.length) {
    await Promise.allSettled(
      recipients.userIds.map((uid) =>
        notifyUser(uid, {
          kind: 'REPORT',
          severity: 'INFO',
          title: subj,
          body: `Spend ${fmt(snapshot.spend.total)} · ${snapshot.alerts.open} open alerts · ${snapshot.tasksOverdue.length} task quá hạn`,
          link: '/dashboard',
          email: false,
        }).then(() => result.inappSent++).catch((e) => result.errors.push(`inapp ${uid}: ${e.message}`)),
      ),
    );
  }

  const status = result.errors.length === 0 ? 'OK' : (result.emailsSent + result.telegramSent + result.inappSent > 0 ? 'OK' : 'ERROR');
  await prisma.reportRun.create({
    data: {
      reportId,
      reportName: report.name,
      kind,
      status,
      durationMs: Date.now() - startedAt,
      emailsSent: result.emailsSent,
      telegramSent: result.telegramSent,
      inappSent: result.inappSent,
      errorMessage: result.errors.length ? result.errors.join('; ').slice(0, 1000) : null,
      htmlPreview: html.slice(0, 1000),
    },
  });
  await prisma.scheduledReport.update({
    where: { id: report.id },
    data: { lastRunAt: new Date(), lastRunStatus: status, lastRunError: result.errors.length ? result.errors[0].slice(0, 500) : null, nextDueAt: computeNextDue(report.cron) },
  });
  log.info(`report ${report.name} ran in ${Date.now() - startedAt}ms · ${JSON.stringify(result)}`);
  return { ok: true, result };
}

export function computeNextDue(cron: string): Date | null {
  // Minimal cron: minute hour day month weekday — supports * and integers.
  // Used for next-due display, not authoritative scheduling (real cron lives in deploy).
  try {
    const parts = cron.trim().split(/\s+/);
    if (parts.length !== 5) return null;
    const [m, h, dom, mon, dow] = parts;
    const now = new Date();
    for (let i = 0; i < 60 * 24 * 7; i++) {
      const next = new Date(now.getTime() + i * 60 * 1000);
      if (next.getTime() <= now.getTime()) continue;
      if (m !== '*' && next.getMinutes() !== Number(m)) continue;
      if (h !== '*' && next.getHours() !== Number(h)) continue;
      if (dom !== '*' && next.getDate() !== Number(dom)) continue;
      if (mon !== '*' && next.getMonth() + 1 !== Number(mon)) continue;
      if (dow !== '*' && next.getDay() !== Number(dow)) continue;
      next.setSeconds(0, 0);
      return next;
    }
  } catch {}
  return null;
}

export async function runDueReports(now: Date = new Date()): Promise<{ ran: number; results: Array<{ id: number; name: string; result: ChannelResult | null; error?: string }> }> {
  const reports = await prisma.scheduledReport.findMany({ where: { enabled: true } });
  const results: Array<{ id: number; name: string; result: ChannelResult | null; error?: string }> = [];
  for (const r of reports) {
    const due = r.nextDueAt || computeNextDue(r.cron);
    if (due && due.getTime() <= now.getTime()) {
      const out = await runReport(r.id);
      results.push({ id: r.id, name: r.name, result: out.result || null, error: out.error });
    }
  }
  return { ran: results.length, results };
}
