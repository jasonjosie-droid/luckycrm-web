// Analytics Hub · Phase C · Employees · Tasks (D25 nested route).
// FIX-F10 · STAFF sees ONLY tasks assigned to self (getActiveEmployeeId).
// LEADER+ · full team tasks scoped to visible workspaces.
// FIX-G2 · deleted assigned employee → "Người dùng đã xoá" placeholder.
//
// Reveal via Employee.workspaceId ∈ visibleWs (visibleEmployeesFilter).
// TrackPageView audit `hr.employees.tasks.view`.

import Link from 'next/link';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { evaluateWsRole } from '@/lib/rbac-gate';
import { visibleEmployeesFilter } from '@/lib/access';
import { getActiveEmployeeId } from '@/lib/employee-context';
import { parseDeepLink } from '@/lib/analytics/deep-link-schema';
import PaginationControl from '../../analytics-hub/_components/PaginationControl';
import TrackPageView from '../../analytics-hub/_components/TrackPageView';

export const dynamic = 'force-dynamic';

type PgProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const DELETED_EMP_LABEL = 'Người dùng đã xoá';

export default async function EmployeesTasksPage({ searchParams }: PgProps) {
  const session = await requireSession();
  // K6-α V5 · 1 nguồn evaluateWsRole (D92a) — bỏ inline !isElevated&&!hasAtLeast phủ định (RULE-3).
  const { allowed: isLeaderOrAbove } = await evaluateWsRole(session, 'LEADER');
  const isMember = !isLeaderOrAbove;

  const spRaw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spRaw)) {
    if (typeof v === 'string') sp.set(k, v);
  }
  const parsed = parseDeepLink('employees-tasks', sp);

  // Visible employee IDs — LEADER+ see the full workspace pool; STAFF is
  // trimmed to their own Employee row (FIX-F10 own-only) below.
  const empFilter = await visibleEmployeesFilter(session);
  const visibleEmps = await prisma.employee.findMany({
    where: empFilter,
    select: { id: true, name: true, status: true },
    take: 500,
  });
  const idToEmp = new Map(visibleEmps.map((e) => [e.id, e]));
  let assigneeScope: number[] | null = visibleEmps.map((e) => e.id);

  if (isMember) {
    const selfEmpId = await getActiveEmployeeId(session);
    assigneeScope = selfEmpId ? [selfEmpId] : [];
  } else if (parsed.assignee) {
    // LEADER+ may narrow by ?assignee=<id>.
    const asn = Number(parsed.assignee);
    if (Number.isFinite(asn) && idToEmp.has(asn)) assigneeScope = [asn];
  }

  const where: Prisma.TaskWhereInput = {
    ...(assigneeScope
      ? { assignedEmployeeId: { in: assigneeScope } }
      : { assignedEmployeeId: { in: [] } }), // no scope → block
    ...(parsed.priority
      ? { priority: parsed.priority === 'MED' ? 'MEDIUM' : parsed.priority }
      : {}),
    ...(parsed.done === true ? { status: 'DONE' }
        : parsed.done === false ? { status: { not: 'DONE' } }
        : {}),
  };

  const orderBy: Prisma.TaskOrderByWithRelationInput =
    parsed.sort === 'priority' ? { priority: parsed.order }
    : parsed.sort === 'title' ? { title: parsed.order }
    : { dueDate: parsed.order }; // default dueAt

  const skip = (parsed.page - 1) * parsed.pageSize;

  const [rows, totalRows] = await Promise.all([
    prisma.task.findMany({
      where,
      select: {
        id: true, title: true, status: true, priority: true,
        assignedEmployeeId: true, dueDate: true, relatedCid: true,
      },
      orderBy,
      take: parsed.pageSize,
      skip,
    }),
    prisma.task.count({ where }),
  ]);

  return (
    <div>
      <TrackPageView action="hr.employees.tasks.view" />

      <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
        <div>
          <h1 className="text-2xl font-semibold text-primary mb-1">Tasks</h1>
          <p className="muted text-sm">
            {isMember
              ? 'Nhiệm vụ được giao cho bạn. LEADER+ mở rộng ra toàn team.'
              : 'Danh sách nhiệm vụ toàn team, lọc theo mức ưu tiên & trạng thái hoàn thành.'}
          </p>
        </div>
      </div>

      <FiltersRow
        priority={parsed.priority ?? ''}
        done={parsed.done}
        isMember={isMember}
        assignee={parsed.assignee ?? ''}
        emps={visibleEmps}
      />

      <section className="rounded-box border border-decorative bg-surface-panel overflow-x-auto mt-3 hidden md:block">
        <table className="lp-table min-w-full text-sm">
          <thead>
            <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
              <th scope="col" className="text-left px-3 py-2">Task</th>
              <th scope="col" className="text-left px-3 py-2">Assignee</th>
              <th scope="col" className="text-left px-3 py-2">Priority</th>
              <th scope="col" className="text-left px-3 py-2">Due</th>
              <th scope="col" className="text-left px-3 py-2">Status</th>
              <th scope="col" className="text-left px-3 py-2">Liên quan CID</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="text-center text-secondary py-8">
                  {isMember
                    ? 'Chưa có task nào được giao cho bạn.'
                    : 'Không có task nào khớp filter.'}
                </td>
              </tr>
            ) : (
              rows.map((t) => {
                const emp = t.assignedEmployeeId ? idToEmp.get(t.assignedEmployeeId) : null;
                const empName = emp?.name ?? (t.assignedEmployeeId ? DELETED_EMP_LABEL : '—');
                return (
                  <tr key={t.id} className="border-b border-decorative last:border-0">
                    <td className="text-left px-3 py-2 text-primary">{t.title}</td>
                    <td className="text-left px-3 py-2 text-primary">
                      {empName}
                    </td>
                    <td className="text-left px-3 py-2">
                      <PriorityChip priority={t.priority} />
                    </td>
                    <td className="text-left px-3 py-2 text-secondary tabular-nums">
                      {t.dueDate ?? '—'}
                    </td>
                    <td className="text-left px-3 py-2">
                      <StatusChip status={t.status} />
                    </td>
                    <td className="text-left px-3 py-2 text-secondary">
                      {t.relatedCid ? (
                        <Link
                          href={`/accounts/${t.relatedCid}`}
                          className="text-link hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                        >
                          {t.relatedCid}
                        </Link>
                      ) : '—'}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>

      <ul className="lp-mobile-card-list md:hidden mt-3">
        {rows.length === 0 ? (
          <li className="lp-mobile-card muted text-center py-8">
            {isMember ? 'Chưa có task nào được giao cho bạn.' : 'Không có task nào khớp filter.'}
          </li>
        ) : rows.map((t) => {
          const emp = t.assignedEmployeeId ? idToEmp.get(t.assignedEmployeeId) : null;
          const empName = emp?.name ?? (t.assignedEmployeeId ? DELETED_EMP_LABEL : '—');
          return (
            <li key={t.id} className="lp-mobile-card">
              <div className="lp-mobile-card-header">
                <span>{t.title}</span>
                <PriorityChip priority={t.priority} />
              </div>
              <div className="lp-mobile-card-row">
                <span className="lp-mobile-card-label">Assignee</span>
                <span className="lp-mobile-card-value text-primary">{empName}</span>
              </div>
              <div className="lp-mobile-card-row">
                <span className="lp-mobile-card-label">Due</span>
                <span className="lp-mobile-card-value text-secondary tabular-nums">{t.dueDate ?? '—'}</span>
              </div>
              <div className="lp-mobile-card-row">
                <span className="lp-mobile-card-label">Status</span>
                <span className="lp-mobile-card-value"><StatusChip status={t.status} /></span>
              </div>
              <div className="lp-mobile-card-row">
                <span className="lp-mobile-card-label">CID</span>
                <span className="lp-mobile-card-value text-secondary">
                  {t.relatedCid ? (
                    <Link
                      href={`/accounts/${t.relatedCid}`}
                      className="text-link hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      {t.relatedCid}
                    </Link>
                  ) : '—'}
                </span>
              </div>
            </li>
          );
        })}
      </ul>

      <PaginationControl page={parsed.page} pageSize={parsed.pageSize} totalRows={totalRows} />
    </div>
  );
}

function PriorityChip({ priority }: { priority: string }) {
  const p = priority.toUpperCase();
  const cls = p === 'HIGH' ? 'border-status-bad-line bg-status-bad-bg text-status-bad-fg'
    : p === 'LOW' ? 'border-status-good-line bg-status-good-bg text-status-good-fg'
    : 'border-status-warn-line bg-status-warn-bg text-status-warn-fg';
  const label = p === 'MEDIUM' ? 'MED' : p;
  return (
    <span className={`inline-flex items-center rounded-field border px-2 py-0.5 text-xs font-semibold ${cls}`}>
      {label}
    </span>
  );
}

function StatusChip({ status }: { status: string }) {
  const s = status.toUpperCase();
  const cls = s === 'DONE' ? 'border-status-good-line bg-status-good-bg text-status-good-fg'
    : s === 'IN_PROGRESS' ? 'border-status-info-line bg-status-info-bg text-status-info-fg'
    : 'border-decorative bg-surface-raised text-secondary';
  return (
    <span className={`inline-flex items-center rounded-field border px-2 py-0.5 text-xs font-semibold ${cls}`}>
      {s}
    </span>
  );
}

function FiltersRow({
  priority, done, isMember, assignee, emps,
}: {
  priority: string;
  done: boolean | undefined;
  isMember: boolean;
  assignee: string;
  emps: Array<{ id: number; name: string }>;
}) {
  const PRIORITIES = ['', 'HIGH', 'MED', 'LOW'];
  const DONE_LABELS: Array<{ value: string; label: string }> = [
    { value: '', label: 'All' },
    { value: 'false', label: 'Chưa xong' },
    { value: 'true', label: 'Đã xong' },
  ];
  const doneStr = done === true ? 'true' : done === false ? 'false' : '';

  function build(next: Partial<{ priority: string; done: string; assignee: string }>) {
    const params = new URLSearchParams();
    const p = next.priority ?? priority;
    const d = next.done ?? doneStr;
    const a = next.assignee ?? assignee;
    if (p) params.set('priority', p);
    if (d) params.set('done', d);
    if (a) params.set('assignee', a);
    return `/employees/tasks${params.size ? `?${params.toString()}` : ''}`;
  }

  return (
    <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-4 text-xs">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-secondary">Priority:</span>
        {PRIORITIES.map((p) => {
          const active = p === priority;
          return (
            <Link
              key={p || 'all'}
              href={build({ priority: p })}
              className={
                active
                  ? 'min-h-[32px] px-3 py-1 rounded-field bg-action-primary text-white font-semibold flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
                  : 'min-h-[32px] px-3 py-1 rounded-field border border-decorative bg-surface-panel text-primary hover:bg-surface-raised flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
              }
            >
              {p || 'All'}
            </Link>
          );
        })}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-secondary">Status:</span>
        {DONE_LABELS.map((d) => {
          const active = d.value === doneStr;
          return (
            <Link
              key={d.value || 'all'}
              href={build({ done: d.value })}
              className={
                active
                  ? 'min-h-[32px] px-3 py-1 rounded-field bg-action-primary text-white font-semibold flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
                  : 'min-h-[32px] px-3 py-1 rounded-field border border-decorative bg-surface-panel text-primary hover:bg-surface-raised flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
              }
            >
              {d.label}
            </Link>
          );
        })}
      </div>

      {!isMember && emps.length > 0 ? (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-secondary">Assignee:</span>
          <Link
            href={build({ assignee: '' })}
            className={
              !assignee
                ? 'min-h-[32px] px-3 py-1 rounded-field bg-action-primary text-white font-semibold flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
                : 'min-h-[32px] px-3 py-1 rounded-field border border-decorative bg-surface-panel text-primary hover:bg-surface-raised flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
            }
          >
            All
          </Link>
          {emps.slice(0, 8).map((e) => {
            const active = assignee === String(e.id);
            return (
              <Link
                key={e.id}
                href={build({ assignee: String(e.id) })}
                className={
                  active
                    ? 'min-h-[32px] px-3 py-1 rounded-field bg-action-primary text-white font-semibold flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
                    : 'min-h-[32px] px-3 py-1 rounded-field border border-decorative bg-surface-panel text-primary hover:bg-surface-raised flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-focus'
                }
              >
                {e.name}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
