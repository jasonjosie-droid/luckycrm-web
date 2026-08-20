// K9b · SỔ KÝ QUỸ 2 CHÂN · API `/api/treasury/accounts/[id]` (D32 · D40 · D99 · D100c)
//
// PATCH  — checkApiRole('FOUNDER') — rename / toggle active / edit note.
// DELETE — checkApiRole('FOUNDER') — soft delete (active=false) nếu có transfer ref;
//          hard delete nếu 0 ref (D99·D100c cưỡng chế toàn vẹn — mất transfer là mất
//          bằng chứng chuyển tiền, còn lịch sử là chứng cứ D32).

import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { assertRowOwnership } from '../../_helpers/workspace-scope';

export const runtime = 'nodejs';

const NAME_MAX = 120;

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;

  const { id: idStr } = await ctx.params;
  const id = Number(idStr);
  if (!Number.isFinite(id) || id <= 0) return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });

  const found = await prisma.treasuryAccount.findUnique({ where: { id } });
  const { row, guard } = await assertRowOwnership(gate, found);
  if (guard) return guard;
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const data: { name?: string; active?: boolean; note?: string | null } = {};
  if (typeof body?.name === 'string') {
    const name = body.name.trim().slice(0, NAME_MAX);
    if (!name) return NextResponse.json({ ok: false, error: 'name cannot be empty' }, { status: 400 });
    data.name = name;
  }
  if (typeof body?.active === 'boolean') data.active = body.active;
  if (body?.note !== undefined) data.note = body.note != null ? String(body.note).slice(0, 500) : null;

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ ok: false, error: 'no fields to update' }, { status: 400 });
  }

  try {
    const updated = await prisma.treasuryAccount.update({ where: { id }, data });
    return NextResponse.json({ ok: true, row: updated });
  } catch (e: unknown) {
    if (typeof e === 'object' && e !== null && 'code' in e && (e as { code?: string }).code === 'P2002') {
      return NextResponse.json({ ok: false, error: 'account with same kind + name already exists' }, { status: 409 });
    }
    throw e;
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;

  const { id: idStr } = await ctx.params;
  const id = Number(idStr);
  if (!Number.isFinite(id) || id <= 0) return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });

  const found = await prisma.treasuryAccount.findUnique({ where: { id } });
  const { row, guard } = await assertRowOwnership(gate, found);
  if (guard) return guard;
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });

  // D99·D100c · cưỡng chế toàn vẹn: có transfer ref ⇒ soft delete (active=false).
  const refCount = await prisma.treasuryTransfer.count({
    where: { OR: [{ fromAccountId: id }, { toAccountId: id }] },
  });

  if (refCount > 0) {
    const updated = await prisma.treasuryAccount.update({ where: { id }, data: { active: false } });
    return NextResponse.json({ ok: true, row: updated, softDeleted: true, refCount });
  }

  await prisma.treasuryAccount.delete({ where: { id } });
  return NextResponse.json({ ok: true, hardDeleted: true });
}
