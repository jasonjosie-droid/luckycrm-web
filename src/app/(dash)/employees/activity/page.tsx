// Analytics Hub · Phase C · Employees · Activity (D25 nested route).
// Union feed AuditLog + SyncLog · scoped by workspace membership +
// visible CID (SyncLog). FIX-F10 · STAFF masks actor name (except self).
// FIX-G2 · deleted actor → "Người dùng đã xoá" placeholder.
//
// DATA_CONTRACT §7.8 · sort by `at` DESC, paginate 25/50/100.
// TrackPageView audit `hr.employees.activity.view`.

import { prisma } from '@/lib/db';
import { requireSession, type Session } from '@/lib/auth';
import { evaluateWsRole } from '@/lib/rbac-gate';
import { visibleCidList } from '@/lib/access';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { parseDeepLink } from '@/lib/analytics/deep-link-schema';
import PaginationControl from '../../analytics-hub/_components/PaginationControl';
import TrackPageView from '../../analytics-hub/_components/TrackPageView';

export const dynamic = 'force-dynamic';

type PgProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const DELETED_ACTOR = 'Người dùng đã xoá';
const MASKED_ACTOR = 'Đồng nghiệp';

type FeedRow = {
  source: 'audit' | 'sync';
  id: string; // stable dedupe key
  action: string;
  actorUserId: number | null;
  actorLabel: string; // pre-resolved after mask/G2
  target: string;
  at: Date;
};

async function resolveWorkspaceUserIds(session: Session): Promise<number[]> {
  // D464 (Block 2a): EVERY session — incl. elevated — is scoped to members of its
  // own active workspace. No all-tenant (null) bypass. No active ws = [] (block).
  const { wsId: activeWs } = await resolveEffectiveWorkspaceId(session);
  if (!activeWs) return [];
  const members = await prisma.membership.findMany({
    where: { workspaceId: activeWs },
    select: { userId: true },
  });
  return members.map((m) => m.userId);
}

export default async function EmployeesActivityPage({ searchParams }: PgProps) {
  const session = await requireSession();
  // K6-α V5 · 1 nguồn evaluateWsRole (D92a) — bỏ inline !isElevated&&!hasAtLeast phủ định (RULE-3).
  const { allowed: isLeaderOrAbove } = await evaluateWsRole(session, 'LEADER');
  const isMember = !isLeaderOrAbove;

  const spRaw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spRaw)) {
    if (typeof v === 'string') sp.set(k, v);
  }
  const parsed = parseDeepLink('employees-activity', sp);

  const workspaceUserIds = await resolveWorkspaceUserIds(session);
  const visibleCids = await visibleCidList(session);

  // D464 (Block 2a): always scope by own-workspace member ids (no all-tenant).
  // An `?actor=` filter must INTERSECT the workspace scope, never replace it — a
  // cross-tenant actor id resolves to an empty set (block), not a cross-ws read.
  const actorNum = parsed.actor ? Number(parsed.actor) : null;
  const scopedUserIds = actorNum != null
    ? (workspaceUserIds.includes(actorNum) ? [actorNum] : [])
    : workspaceUserIds;
  const auditWhere = {
    userId: { in: scopedUserIds },
    ...(parsed.action ? { action: { contains: parsed.action } } : {}),
  };
  const syncWhere = {
    ...(visibleCids === null ? {} : visibleCids.length === 0 ? { cid: '__no_match__' } : { cid: { in: visibleCids } }),
  };

  // Pull a generous slice from both, then union+sort+paginate in memory.
  // Cap at 500 raw rows per source before union — page size ≤100, so fine.
  const [auditRows, syncRows, auditTotal, syncTotal] = await Promise.all([
    prisma.auditLog.findMany({
      where: auditWhere,
      select: { id: true, action: true, userId: true, userEmail: true, target: true, targetId: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 500,
    }),
    prisma.syncLog.findMany({
      where: syncWhere,
      select: { id: true, source: true, cid: true, status: true, recordsReceived: true, startedAt: true },
      orderBy: { startedAt: 'desc' },
      take: 500,
    }),
    prisma.auditLog.count({ where: auditWhere }),
    prisma.syncLog.count({ where: syncWhere }),
  ]);

  // Actor resolution: gather all userIds → look up Employee.name via User.email→Employee.email
  const actorIds = Array.from(new Set(auditRows.map((a) => a.userId).filter((n): n is number => n != null)));
  const actorUsers = actorIds.length
    ? await prisma.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const userById = new Map(actorUsers.map((u) => [u.id, u]));

  function actorLabelFor(userId: number | null, userEmail: string | null): string {
    if (userId == null) return DELETED_ACTOR;
    const u = userById.get(userId);
    if (!u) return DELETED_ACTOR; // user row deleted (FIX-G2)
    if (isMember && userId !== session.sub) return MASKED_ACTOR;
    return u.name || u.email || (userEmail ?? DELETED_ACTOR);
  }

  const feed: FeedRow[] = [
    ...auditRows.map<FeedRow>((a) => ({
      source: 'audit',
      id: `a${a.id}`,
      action: a.action,
      actorUserId: a.userId ?? null,
      actorLabel: actorLabelFor(a.userId ?? null, a.userEmail ?? null),
      target: [a.target, a.targetId].filter(Boolean).join(':') || '—',
      at: a.createdAt,
    })),
    ...syncRows.map<FeedRow>((s) => ({
      source: 'sync',
      id: `s${s.id}`,
      action: `sync.${s.source ?? 'unknown'}`,
      actorUserId: null,
      actorLabel: '—', // sync events are system-driven, no user actor
      target: s.cid ?? '—',
      at: s.startedAt,
    })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  const totalRows = auditTotal + syncTotal;
  const skip = (parsed.page - 1) * parsed.pageSize;
  const paged = feed.slice(skip, skip + parsed.pageSize);

  return (
    <div>
      <TrackPageView action="hr.employees.activity.view" />

      <div className="mb-4">
        <h1 className="text-2xl font-strong text-primary mb-1">Activity</h1>
        <p className="muted text-sm">
          Nhật ký hành động (audit) + sync log gần đây.
          {isMember && (
            <span> Bạn đang xem ở vai trò STAFF — tên đồng nghiệp được ẩn.</span>
          )}
        </p>
      </div>

      <section className="rounded-box border border-decorative bg-surface-panel overflow-x-auto hidden md:block">
        <table className="lp-table min-w-full text-sm">
          <thead>
            <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
              <th scope="col" className="text-left px-3 py-2">Time</th>
              <th scope="col" className="text-left px-3 py-2">Actor</th>
              <th scope="col" className="text-left px-3 py-2">Action</th>
              <th scope="col" className="text-left px-3 py-2">Target</th>
              <th scope="col" className="text-left px-3 py-2">Nguồn</th>
            </tr>
          </thead>
          <tbody>
            {paged.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center text-secondary py-8">
                  Chưa có event nào khớp filter.
                </td>
              </tr>
            ) : (
              paged.map((f) => (
                <tr key={f.id} className="border-b border-decorative last:border-0">
                  <td className="text-left px-3 py-2 text-secondary tabular-nums">
                    {f.at.toISOString().slice(0, 19).replace('T', ' ')}
                  </td>
                  <td className="text-left px-3 py-2 text-primary">{f.actorLabel}</td>
                  <td className="text-left px-3 py-2">
                    <code className="text-xs text-primary">{f.action}</code>
                  </td>
                  <td className="text-left px-3 py-2 text-secondary">{f.target}</td>
                  <td className="text-left px-3 py-2">
                    <SourceChip source={f.source} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      <ul className="lp-mobile-card-list md:hidden">
        {paged.length === 0 ? (
          <li className="lp-mobile-card muted text-center py-8">Chưa có event nào khớp filter.</li>
        ) : paged.map((f) => (
          <li key={f.id} className="lp-mobile-card">
            <div className="lp-mobile-card-header">
              <span className="text-secondary tabular-nums text-xs">{f.at.toISOString().slice(0, 19).replace('T', ' ')}</span>
              <SourceChip source={f.source} />
            </div>
            <div className="lp-mobile-card-row">
              <span className="lp-mobile-card-label">Actor</span>
              <span className="lp-mobile-card-value text-primary">{f.actorLabel}</span>
            </div>
            <div className="lp-mobile-card-row">
              <span className="lp-mobile-card-label">Action</span>
              <span className="lp-mobile-card-value"><code className="text-xs text-primary">{f.action}</code></span>
            </div>
            <div className="lp-mobile-card-row">
              <span className="lp-mobile-card-label">Target</span>
              <span className="lp-mobile-card-value text-secondary">{f.target}</span>
            </div>
          </li>
        ))}
      </ul>

      <PaginationControl page={parsed.page} pageSize={parsed.pageSize} totalRows={totalRows} />
    </div>
  );
}

function SourceChip({ source }: { source: 'audit' | 'sync' }) {
  const cls = source === 'audit'
    ? 'border-status-info-line bg-status-info-bg text-status-info-fg'
    : 'border-status-good-line bg-status-good-bg text-status-good-fg';
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${cls}`}>
      {source}
    </span>
  );
}
