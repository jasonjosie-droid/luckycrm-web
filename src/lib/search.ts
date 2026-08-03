import { prisma } from './db';
import type { Session } from './auth';
import { hasAtLeast, getEffectiveRole } from './auth';
import { visibleAccountsFilter, visibleCidList, visibleEmployeesFilter, visibleProjectsFilter } from './access';
import { getActiveEmployeeId } from './employee-context';

export type SearchHit = {
  id: string;
  type: 'account' | 'campaign' | 'employee' | 'project' | 'task' | 'alert' | 'page';
  title: string;
  sub: string;
  href: string;
  score: number;
  snippet?: string;
};

export type SearchResponse = {
  ok: true;
  query: string;
  tokens: string[];
  total: number;
  facets: Record<string, number>;
  hits: SearchHit[];
  tookMs: number;
};

function tokenize(q: string): string[] {
  return q.toLowerCase().split(/[\s,;]+/).map((s) => s.trim()).filter((s) => s.length >= 1);
}

// BM25-lite scoring:
// - exact match (case-insensitive) 100
// - starts with 50
// - contains 10
// - multi-token AND bonus 20
// - field weight: title 1.0, sub/hint 0.4
function scoreText(text: string | null | undefined, tokens: string[], weight: number): number {
  if (!text) return 0;
  const lower = text.toLowerCase();
  let s = 0;
  let allContain = tokens.length > 0;
  for (const t of tokens) {
    if (lower === t) s += 100;
    else if (lower.startsWith(t)) s += 50;
    else if (lower.includes(t)) s += 10;
    else allContain = false;
  }
  if (allContain && tokens.length > 1) s += 20;
  return s * weight;
}

function snippet(text: string | null | undefined, tokens: string[], maxLen = 120): string | undefined {
  if (!text) return undefined;
  const lower = text.toLowerCase();
  for (const t of tokens) {
    const idx = lower.indexOf(t);
    if (idx >= 0) {
      const start = Math.max(0, idx - 30);
      const end = Math.min(text.length, idx + t.length + 60);
      return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
    }
  }
  return text.length > maxLen ? text.slice(0, maxLen) + '…' : text;
}

const PAGES: Array<{ label: string; href: string; hint: string; role?: string }> = [
  { label: 'Dashboard', href: '/dashboard', hint: 'overview home' },
  { label: 'Accounts', href: '/accounts', hint: 'cid tài khoản' },
  { label: 'Campaigns', href: '/campaigns', hint: 'chiến dịch' },
  { label: 'Alerts', href: '/alerts', hint: 'cảnh báo' },
  { label: 'Anomaly detection', href: '/anomalies', hint: 'z-score spike drop' },
  { label: 'AI insights', href: '/ai', hint: 'claude gemini insight' },
  { label: 'Employees', href: '/employees', hint: 'nhân sự' },
  { label: 'Departments', href: '/departments', hint: 'phòng ban' },
  { label: 'Projects', href: '/projects', hint: 'dự án' },
  { label: 'Tasks', href: '/tasks', hint: 'công việc' },
  { label: 'Attendance', href: '/attendance', hint: 'chấm công' },
  { label: 'KPI', href: '/kpi', hint: 'goal mục tiêu' },
  { label: 'Payroll', href: '/payroll', hint: 'lương' },
  { label: 'Gamification', href: '/gamification', hint: 'badge xp level' },
  { label: 'Notifications', href: '/notifications', hint: 'thông báo' },
  { label: 'Scheduled reports', href: '/reports', hint: 'báo cáo tự động' },
  { label: 'API keys', href: '/api-keys', hint: 'token integration', role: 'ADMIN' },
  { label: 'Webhooks', href: '/webhooks', hint: 'outgoing hook', role: 'ADMIN' },
  { label: 'Devices', href: '/devices', hint: 'extension command channel', role: 'ADMIN' },
  { label: 'Users', href: '/users', hint: 'quản lý user', role: 'ADMIN' },
  { label: 'Audit log', href: '/audit-log', hint: 'lịch sử hoạt động', role: 'ADMIN' },
  { label: 'Settings hub', href: '/settings', hint: 'cấu hình', role: 'ADMIN' },
  { label: 'Bảo mật (2FA)', href: '/security', hint: 'totp two-factor' },
  { label: 'Extension guide', href: '/extension-guide', hint: 'cài đặt extension' },
  { label: 'Import JSON', href: '/import', hint: 'nhập dữ liệu' },
];

export async function searchAll(query: string, session: Session, opts: { category?: string; limit?: number } = {}): Promise<SearchResponse> {
  const startedAt = Date.now();
  const tokens = tokenize(query);
  if (tokens.length === 0) {
    return { ok: true, query, tokens, total: 0, facets: {}, hits: [], tookMs: Date.now() - startedAt };
  }
  const limit = Math.min(200, opts.limit || 40);
  const category = opts.category || 'all';
  const wsRole = (await getEffectiveRole(session)).wsRole ?? '';
  const isMgr = hasAtLeast(wsRole, 'MANAGER');
  const isAdmin = hasAtLeast(wsRole, 'ADMIN');
  const accWhere = await visibleAccountsFilter(session);

  const likeOr = tokens.map((t) => `%${t}%`);
  const orClause = (fields: string[]) => ({
    OR: fields.flatMap((f) => likeOr.map((v) => ({ [f]: { contains: v.slice(1, -1) } }))),
  });

  const runAccounts = category === 'all' || category === 'accounts';
  const runCampaigns = category === 'all' || category === 'campaigns';
  const runEmployees = (category === 'all' || category === 'employees') && isMgr;
  const runProjects = category === 'all' || category === 'projects';
  const runTasks = category === 'all' || category === 'tasks';
  const runAlerts = category === 'all' || category === 'alerts';

  // P-B.4: scope alert search to the caller's visible CIDs (null = system identity →
  // all, incl. null-cid). A tenant no longer surfaces other workspaces' alerts.
  const alertCids = runAlerts ? await visibleCidList(session) : null;

  // go-live-3f X1d: resolve active-workspace Employee id (per-ws HR).
  const activeEmpId = isMgr || !runTasks ? null : await getActiveEmployeeId(session);

  // go-live-3f X4: employee/project search scope by active workspace (leak fix).
  const [empFilter, projFilter] = await Promise.all([
    runEmployees ? visibleEmployeesFilter(session) : Promise.resolve({}),
    runProjects ? visibleProjectsFilter(session) : Promise.resolve({}),
  ]);

  const [accounts, campaigns, employees, projects, tasks, alerts] = await Promise.all([
    runAccounts ? prisma.googleAdsAccount.findMany({
      where: { AND: [accWhere, orClause(['cid', 'accountName', 'note'])] },
      take: 40,
      select: { cid: true, accountName: true, note: true, computedStatus: true, currency: true },
    }) : Promise.resolve([]),
    runCampaigns ? prisma.campaign.findMany({
      where: { AND: [orClause(['campaignName']), Object.keys(accWhere).length ? { account: accWhere } : {}] },
      take: 40,
      select: { id: true, campaignName: true, status: true, currency: true, cost: true, account: { select: { cid: true } } },
    }) : Promise.resolve([]),
    runEmployees ? prisma.employee.findMany({
      where: { AND: [empFilter, orClause(['name', 'email'])] },
      take: 30, select: { id: true, name: true, email: true, role: true, status: true },
    }) : Promise.resolve([]),
    runProjects ? prisma.project.findMany({
      where: { AND: [projFilter, orClause(['name', 'code'])] },
      take: 20, select: { id: true, name: true, code: true, status: true },
    }) : Promise.resolve([]),
    runTasks ? prisma.task.findMany({
      where: { AND: [orClause(['title', 'description']), isMgr ? {} : { assignedEmployeeId: activeEmpId ?? -1 }] },
      take: 30, select: { id: true, title: true, description: true, status: true, priority: true },
    }) : Promise.resolve([]),
    runAlerts ? prisma.alert.findMany({
      where: { AND: [orClause(['title', 'message', 'type']), alertCids ? { relatedCid: { in: alertCids } } : {}] },
      take: 30, select: { id: true, title: true, message: true, severity: true, relatedCid: true, status: true, type: true },
    }) : Promise.resolve([]),
  ]);

  const hits: SearchHit[] = [];

  for (const a of accounts) {
    const score = scoreText(a.cid, tokens, 1.2) + scoreText(a.accountName, tokens, 1.0) + scoreText(a.note, tokens, 0.4);
    if (score > 0) hits.push({ id: `account:${a.cid}`, type: 'account', title: a.accountName || a.cid, sub: `${a.cid} · ${a.computedStatus || '?'}`, href: `/accounts/${a.cid}`, score, snippet: snippet(a.note, tokens) });
  }
  for (const c of campaigns) {
    const score = scoreText(c.campaignName, tokens, 1.0) + scoreText(c.account.cid, tokens, 0.6);
    if (score > 0) hits.push({ id: `campaign:${c.id}`, type: 'campaign', title: c.campaignName, sub: `${c.account.cid} · ${c.status || '?'}`, href: `/accounts/${c.account.cid}`, score });
  }
  for (const e of employees) {
    const score = scoreText(e.name, tokens, 1.0) + scoreText(e.email, tokens, 0.7);
    if (score > 0) hits.push({ id: `employee:${e.id}`, type: 'employee', title: e.name, sub: `${e.email} · ${e.role}`, href: '/employees', score });
  }
  for (const p of projects) {
    const score = scoreText(p.name, tokens, 1.0) + scoreText(p.code, tokens, 1.2);
    if (score > 0) hits.push({ id: `project:${p.id}`, type: 'project', title: p.name, sub: p.code + (p.status ? ' · ' + p.status : ''), href: '/projects', score });
  }
  for (const t of tasks) {
    const score = scoreText(t.title, tokens, 1.0) + scoreText(t.description, tokens, 0.4);
    if (score > 0) hits.push({ id: `task:${t.id}`, type: 'task', title: t.title, sub: `${t.priority} · ${t.status}`, href: '/tasks', score, snippet: snippet(t.description, tokens) });
  }
  for (const a of alerts) {
    const score = scoreText(a.title, tokens, 1.0) + scoreText(a.message, tokens, 0.4) + scoreText(a.type, tokens, 0.6);
    if (score > 0) hits.push({ id: `alert:${a.id}`, type: 'alert', title: a.title, sub: `${a.severity}${a.relatedCid ? ' · ' + a.relatedCid : ''} · ${a.status}`, href: a.relatedCid ? `/accounts/${a.relatedCid}` : '/alerts', score, snippet: snippet(a.message, tokens) });
  }

  if (category === 'all' || category === 'pages') {
    for (const p of PAGES) {
      if (p.role === 'ADMIN' && !isAdmin) continue;
      const score = scoreText(p.label, tokens, 1.0) + scoreText(p.hint, tokens, 0.4);
      if (score > 0) hits.push({ id: `page:${p.href}`, type: 'page', title: p.label, sub: p.href, href: p.href, score });
    }
  }

  hits.sort((a, b) => b.score - a.score);
  const facets: Record<string, number> = {};
  hits.forEach((h) => { facets[h.type] = (facets[h.type] || 0) + 1; });

  return { ok: true, query, tokens, total: hits.length, facets, hits: hits.slice(0, limit), tookMs: Date.now() - startedAt };
}

export async function saveHistory(userId: number, query: string, hitCount: number, category?: string) {
  await prisma.searchHistory.create({ data: { userId, query, hitCount, category } }).catch(() => {});
}

export async function getHistory(userId: number, limit = 10) {
  const rows = await prisma.searchHistory.findMany({
    where: { userId }, orderBy: { createdAt: 'desc' }, take: limit * 3,
    select: { query: true, category: true, hitCount: true, createdAt: true },
  });
  const seen = new Set<string>();
  const out: typeof rows = [];
  for (const r of rows) {
    const k = r.query.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
    if (out.length >= limit) break;
  }
  return out;
}
