// K4b · D115b · DELETE Expense — nhập kiểu sổ cho "Rút quỹ" (V5).
//
// Xoá tại chỗ (in-row confirm ở client · D92 cấm confirm() trình duyệt).
// Quyền: khớp POST hiện tại (STAFF+ với STAFF cần treasury.expense.create;
// LEADER+ auto-pass). Ownership workspace.
// KHÔNG PATCH ở khối này — inline edit deferred (K4b confess).
//
// Xoá cross-workspace/cross-category = leak · gác kép qua workspaceId.

import { NextResponse } from 'next/server';
import { requireSession, hasWsRole } from '@/lib/auth';
import { checkFounderPowerApi } from '@/lib/founder-powers-server';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';
import { invalidateDashboardBroad } from '@/lib/dashboard/cache-invalidator';

export const runtime = 'nodejs';

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  if (!(await hasWsRole(session, 'STAFF'))) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
  if (!session.isSystem && !(await hasWsRole(session, 'LEADER'))) {
    const powerGate = await checkFounderPowerApi('treasury.expense.create');
    if (powerGate instanceof Response) return powerGate;
  }

  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });

  const row = await prisma.expense.findUnique({ where: { id }, select: { workspaceId: true } });
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });

  if (!session.isSystem) {
    const workspaceId = await writeWorkspaceId(session);
    if (workspaceId == null || row.workspaceId !== workspaceId) {
      return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
    }
  }

  await prisma.expense.delete({ where: { id } });
  invalidateDashboardBroad();
  return NextResponse.json({ ok: true });
}
