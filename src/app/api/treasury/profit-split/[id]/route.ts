// K4 · FUND v2 · M10 · PATCH/DELETE ProfitSplit (D38 · D72 · D114f).
//
// D72: tick từng lần — sửa `toCapital` phải phản chiếu ngay vào Quỹ Giữ per
// công thức suy ra (fund-holdings.mjs). Bỏ tick ⇒ tổng GIẢM ĐÚNG khoản đó.
// Quyền FOUNDER+ · kiểm ownership của workspace.

import { NextResponse } from 'next/server';
import { requireSession, hasAtLeast, type Role } from '@/lib/auth';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { profitSplitRepo } from '@/lib/treasury';
import { positiveAmount } from '@/lib/money-safety';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

const WRITE_MIN: Role = 'FOUNDER';

async function gateForRow(session: Awaited<ReturnType<typeof requireSession>>, id: number) {
  const workspaceId = await writeWorkspaceId(session);
  if (workspaceId == null) return { allowed: false as const, status: 400, error: 'workspace resolution failed' };
  const row = await profitSplitRepo.findById(id);
  if (!row) return { allowed: false as const, status: 404, error: 'not found' };
  if (row.workspaceId !== workspaceId && !session.isSystem) {
    return { allowed: false as const, status: 404, error: 'not found' };
  }
  if (!session.isSystem) {
    const membership = await prisma.membership.findFirst({
      where: { workspaceId: row.workspaceId, userId: session.sub },
      select: { role: true },
    });
    if (!membership || !hasAtLeast(membership.role, WRITE_MIN)) {
      return { allowed: false as const, status: 403, error: `${WRITE_MIN}+ required` };
    }
  }
  return { allowed: true as const, row };
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });
  const gate = await gateForRow(session, id);
  if (!gate.allowed) return NextResponse.json({ ok: false, error: gate.error }, { status: gate.status });

  const body = await req.json().catch(() => ({}));
  const patch: { amount?: number; toCapital?: boolean; month?: string; note?: string | null } = {};
  if (body?.amount != null) {
    const amt = positiveAmount(body.amount);
    if (amt == null) return NextResponse.json({ ok: false, error: 'amount must be positive finite' }, { status: 400 });
    patch.amount = amt;
  }
  if (body?.toCapital != null) patch.toCapital = Boolean(body.toCapital);
  if (body?.month != null) {
    const m = String(body.month).trim();
    if (!/^\d{4}-\d{2}$/.test(m)) return NextResponse.json({ ok: false, error: 'month must be YYYY-MM' }, { status: 400 });
    patch.month = m;
  }
  if (body?.note !== undefined) patch.note = body.note ? String(body.note) : null;

  const updated = await profitSplitRepo.update(id, patch);
  return NextResponse.json({ ok: true, row: updated });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });
  const gate = await gateForRow(session, id);
  if (!gate.allowed) return NextResponse.json({ ok: false, error: gate.error }, { status: gate.status });
  await profitSplitRepo.remove(id);
  return NextResponse.json({ ok: true });
}
