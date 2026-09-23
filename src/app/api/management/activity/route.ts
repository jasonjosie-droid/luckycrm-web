// K3c-ACT-UI (2026-08-29 · D297·D301·D308·D073·D211·D226) — backfill endpoint.
//
// Trả về slice ActivityEvent per workspace hiện tại của user, filter theo staff/
// khoảng thời gian. Gate 2 lớp giống /management page (D226 content permission
// gates at every embed). Query: workspaceId + orderBy serverTime + takeWithWarn
// D211 · cap 50 rows.
//
// D308 GUARD: NOT ghi tính năng vào ActivityEvent (view = audit event `activity_
// log_viewed` ghi ở page.tsx, không dual-write). Response Date serialize ISO —
// client Date-coerce (feedback_unstable_cache HARD).

import { requireSession } from '@/lib/auth';
import { requireActivityLogRead } from '@/lib/rbac-gate';
import { resolveActiveWorkspace } from '@/lib/workspace';
import { takeWithWarn } from '@/lib/query/take-with-warn';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ROWS_CAP = 50;

export async function GET(req: Request) {
  const session = await requireSession();
  const workspace = await resolveActiveWorkspace(session);
  if (!workspace && !session.isElevated) {
    return Response.json({ error: 'no-workspace' }, { status: 403 });
  }
  // K3c-ACT-UI · gate qua helper rbac-gate (K6-α M5 khuôn · RULE-3 · 0 inline).
  const guard = await requireActivityLogRead(session);
  if (guard instanceof Response) return guard;
  const url = new URL(req.url);
  const staffRaw = url.searchParams.get('staff');
  const fromRaw = url.searchParams.get('from');
  const toRaw = url.searchParams.get('to');
  const afterRaw = url.searchParams.get('after');
  const staffId = staffRaw && /^\d+$/.test(staffRaw) ? Number(staffRaw) : null;
  const fromDate = parseIso(fromRaw);
  const toDate = parseIso(toRaw);
  const afterDate = parseIso(afterRaw);
  // SYSTEM: bảng cross-workspace nếu wsId=null; non-system: bám workspaceId.
  const workspaceId = workspace?.id;
  const where: Record<string, unknown> = {};
  if (workspaceId !== undefined) where.workspaceId = workspaceId;
  if (staffId !== null) where.actorUserId = staffId;
  const serverTimeFilter: Record<string, Date> = {};
  if (fromDate) serverTimeFilter.gte = fromDate;
  if (toDate) serverTimeFilter.lte = toDate;
  if (afterDate) serverTimeFilter.gt = afterDate;
  if (Object.keys(serverTimeFilter).length > 0) where.serverTime = serverTimeFilter;
  const rows = await takeWithWarn('management-activity', ROWS_CAP, (tx) =>
    tx.activityEvent.findMany({
      where,
      orderBy: [{ serverTime: 'desc' }, { id: 'desc' }],
      take: ROWS_CAP,
      select: {
        id: true,
        workspaceId: true,
        actorUserId: true,
        source: true,
        type: true,
        targetKind: true,
        targetRef: true,
        serverTime: true,
        extTime: true,
      },
    }),
  );
  // Actor names (best-effort lookup, N+1 avoided via dedupe).
  const actorIds = Array.from(new Set(rows.map((r) => r.actorUserId).filter((x): x is number => x != null)));
  const users = actorIds.length
    ? await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true, email: true } })
    : [];
  const nameById = new Map(users.map((u) => [u.id, u.name || u.email]));
  return Response.json({
    events: rows.map((r) => ({
      id: r.id,
      workspaceId: r.workspaceId,
      actorUserId: r.actorUserId,
      actorLabel: r.actorUserId != null ? (nameById.get(r.actorUserId) ?? `user#${r.actorUserId}`) : 'system',
      source: r.source,
      type: r.type,
      targetKind: r.targetKind,
      targetRef: r.targetRef,
      serverTime: r.serverTime.toISOString(),
      extTime: r.extTime?.toISOString() ?? null,
    })),
    limit: ROWS_CAP,
    truncated: rows.length >= ROWS_CAP,
  });
}

function parseIso(s: string | null): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
