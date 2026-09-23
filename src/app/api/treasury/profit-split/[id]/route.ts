// K4 · FUND v2 · M10 · PATCH/DELETE ProfitSplit (D38 · D72 · D114f).
//
// D72: tick từng lần — sửa `toCapital` phải phản chiếu ngay vào Quỹ Giữ per
// công thức suy ra (fund-holdings.mjs). Bỏ tick ⇒ tổng GIẢM ĐÚNG khoản đó.
// Quyền FOUNDER+ · kiểm ownership của workspace.

import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { profitSplitRepo } from '@/lib/treasury';
import { positiveAmount } from '@/lib/money-safety';

export const runtime = 'nodejs';

// K14z-γ-1b · V4 · D168 · thay gateForRow local bằng checkApiRole('FOUNDER') +
// inline row ownership. checkApiRole nội bộ đã kiểm hasWsRole('FOUNDER') tại
// effective ws + SYSTEM bypass. Row check dưới đây neo (row.workspaceId ===
// active ws) — nếu row thuộc ws khác, 404 opaque (không lộ tồn tại).

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const guard = await checkApiRole('FOUNDER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });
  const workspaceId = await writeWorkspaceId(session);
  const row = await profitSplitRepo.findById(id);
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
  // D464 (Block 2a): removed the `&& !session.isElevated` cross-tenant ownership
  // bypass — an elevated session may PATCH only rows in its OWN workspace.
  if (row.workspaceId !== workspaceId) {
    return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
  }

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
  const guard = await checkApiRole('FOUNDER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const { id: rawId } = await ctx.params;
  const id = Number(rawId);
  if (!Number.isFinite(id)) return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });
  const workspaceId = await writeWorkspaceId(session);
  const row = await profitSplitRepo.findById(id);
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
  // D464 (Block 2a): removed the `&& !session.isElevated` cross-tenant ownership
  // bypass — an elevated session may DELETE only rows in its OWN workspace.
  if (row.workspaceId !== workspaceId) {
    return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });
  }
  await profitSplitRepo.remove(id);
  return NextResponse.json({ ok: true });
}
