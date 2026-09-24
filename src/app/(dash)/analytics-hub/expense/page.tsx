// Analytics Hub · Expense tab (RSC · Phase B).
// Header chip breakdown from payload.w13_expense. List body Expense (workspace-scope).

import { requireSession } from '@/lib/auth';
import { evaluateWsRole } from '@/lib/rbac-gate';
import { hasPermission } from '@/lib/permissions/server';
import { fetchDashboardData, MembershipInactiveError } from '@/lib/dashboard/fetch-data';
// Timeframe v2 · Phase C — `parsed.tf` là TimeframeInput; dùng thẳng.
import { resolveTimeframe } from '@/lib/dashboard/timeframe';
import { redirect } from 'next/navigation';
import { Forbidden } from '@/components/errors/Forbidden';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { prisma } from '@/lib/db';
import { parseDeepLink } from '@/lib/analytics/deep-link-schema';
import { resolveSort } from '@/lib/analytics/whitelist-sort';
import { fmtUsd, fmtDate } from '../_components/format';
import CurrencyCell from '../_components/CurrencyCell';
import PaginationControl from '../_components/PaginationControl';
import TrackPageView from '../_components/TrackPageView';
import { PhaseAShell } from '../_components/PhaseAShell';

export const dynamic = 'force-dynamic';

type PgProps = { searchParams: Promise<Record<string, string | string[] | undefined>>; };

export default async function ExpensePage({ searchParams }: PgProps) {
  const session = await requireSession();
  // §K6-β3-b-2 · FIX-1 · D226 · gate `/analytics-hub/expense` OR-mở CÙNG KHUÔN
  // V2 `/expenses` — role LEADER+ HOẶC permKey `expense`. Non-allowed → opaque
  // 404 (P-D pattern D145). Trước FIX-1 chỉ gate LEADER+ ⇒ LEADER bị Mastermind
  // revoke `expense` vẫn vào được, fallback empty render số 0 im lặng (D226
  // gate giả · cùng lớp bệnh W9/Total Bonus).
  const { allowed: roleAllowed } = await evaluateWsRole(session, 'LEADER');
  const expenseVisible = await hasPermission(session, 'expense');
  const allowed = roleAllowed || expenseVisible;
  if (!allowed) {
    // Block 3 (D465/D471): role/permKey gate renders an honest 403 (was opaque 404),
    // consistent with sibling role pages (/expenses, /treasury/fund, /leaderboard).
    return <Forbidden message="Bạn không đủ quyền xem báo cáo này." backHref="/analytics-hub" />;
  }
  const spRaw = await searchParams;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(spRaw)) if (typeof v === 'string') sp.set(k, v);
  const parsed = parseDeepLink('expense', sp);
  const tf = parsed.tf; // TimeframeInput (preset | custom)

  let payload;
  try { payload = await fetchDashboardData(session, tf, 'AGGREGATE_DOMAIN'); }
  catch (e) { if (e instanceof MembershipInactiveError) redirect('/limbo'); throw e; }

  const range = resolveTimeframe(tf);
  // HF-WS-SOURCE (D110b) + D464 (Block 2a): elevated cũng qua resolver đã
  // validate membership — không còn nhánh SYSTEM null (all-tenant). (Trang đã
  // chặn no-membership qua fetchDashboardData → MembershipInactiveError phía trên.)
  const activeWs = (await resolveEffectiveWorkspaceId(session)).wsId;

  const { col, order } = resolveSort('expense', parsed.sort, parsed.order);
  const where = {
    date: { gte: range.from, lte: range.to },
    ...(activeWs ? { workspaceId: activeWs } : {}),
    ...(parsed.category ? { category: parsed.category } : {}),
    // FIX-P2 IDOR guard: employee param filters via createdById; not workspace-cross safe
    // for STAFF — but Expense schema has no assignee, only createdById; keep as filter.
    ...(parsed.employee ? { createdById: Number(parsed.employee) } : {}),
  };

  const orderBy = col === 'spendDate' ? { date: order } : col === 'category' ? { category: order } : col === 'employee' ? { createdById: order } : { amountUsd: order };

  const [rows, totalRows] = await Promise.all([
    prisma.expense.findMany({
      where,
      select: {
        id: true, date: true, category: true, description: true,
        amount: true, currency: true, amountUsd: true,
        paidBy: true, createdById: true, note: true,
      },
      orderBy,
      take: parsed.pageSize,
      skip: (parsed.page - 1) * parsed.pageSize,
    }),
    prisma.expense.count({ where }),
  ]);

  // §K6-β3-b-2 · FIX-1 · D226 · sau OR-gate ở trên, ca còn xảy ra: LEADER
  // auto-pass qua gate role nhưng bị Mastermind revoke `expense` giữa 2
  // await (revoke happens after gate, before fetch — race hiếm nhưng thật).
  // KHÔNG fallback empty (render số 0 giả = gate giả · cùng lớp bệnh D226
  // đã đóng ở dashboard/fund). Notfound opaque.
  if (payload.w13_expense === null) {
    // Block 3 (D465/D471): permKey revoked mid-request → honest 403 (was opaque 404).
    return <Forbidden message="Quyền xem báo cáo này vừa bị thu hồi." backHref="/analytics-hub" />;
  }
  const w13 = payload.w13_expense;

  return (
    <PhaseAShell>
    <div className="space-y-4">
      <TrackPageView action="analytics-hub.expense.view" />

      <section className="rounded-box border border-decorative bg-surface-panel p-5">
        <div className="text-xs text-secondary uppercase tracking-wide">Expense (USD)</div>
        <div className="mt-2 text-3xl font-semibold tabular-nums text-primary">{fmtUsd(w13.totalUsd)}</div>
        <div className="mt-3 flex flex-wrap gap-2">
          {w13.byCategory.length === 0 ? (
            <span className="text-sm text-secondary italic">Chưa có expense entry.</span>
          ) : w13.byCategory.map((c) => (
            <span
              key={c.category}
              className="inline-flex items-center gap-2 rounded-full border border-decorative bg-surface-raised px-3 py-1 text-xs"
            >
              <span className="text-secondary">{c.category}</span>
              <span className="text-primary font-medium tabular-nums">{fmtUsd(c.usd)}</span>
              <span className="text-secondary">·</span>
              <span className="text-secondary tabular-nums">{(c.ratio * 100).toFixed(0)}%</span>
            </span>
          ))}
        </div>
      </section>

      <section className="rounded-box border border-decorative bg-surface-panel p-4 overflow-x-auto">
        <table className="lp-table min-w-full text-sm">
          <thead>
            <tr className="border-b border-decorative text-secondary text-xs uppercase tracking-wide">
              <th className="text-left px-2 py-2">Date</th>
              <th className="text-left px-2 py-2">Category</th>
              <th className="text-left px-2 py-2">Description</th>
              <th className="text-left px-2 py-2">Paid By</th>
              <th className="text-right px-2 py-2">Amount</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-decorative last:border-0">
                <td className="text-left px-2 py-1.5 tabular-nums">{fmtDate(r.date)}</td>
                <td className="text-left px-2 py-1.5">{r.category}</td>
                <td className="text-left px-2 py-1.5">{r.description}</td>
                <td className="text-left px-2 py-1.5">{r.paidBy}</td>
                <CurrencyCell
                  native={r.amount == null ? null : Number(r.amount)}
                  usd={r.amountUsd == null ? null : Number(r.amountUsd)}
                  currency={r.currency}
                />
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr><td colSpan={5} className="text-center px-2 py-6 text-secondary italic">Không có expense entry khớp filter.</td></tr>
            ) : null}
          </tbody>
        </table>
        <PaginationControl page={parsed.page} pageSize={parsed.pageSize} totalRows={totalRows} />
      </section>
    </div>
    </PhaseAShell>
  );
}
