// K9b · SỔ KÝ QUỸ 2 CHÂN · API `/api/treasury/transfers/[id]` (D32 · D40 · D42)
//
// PATCH  — checkApiRole('FOUNDER') — edit amountOut/In · rate · fee · date · note.
//          Không cho đổi from/toAccountId (bảo tồn lịch sử 2 chân · D32).
// DELETE — checkApiRole('FOUNDER') — hard delete (transfer không có child ref).

import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { positiveAmount } from '@/lib/money-safety';
import { assertRowOwnership } from '../../_helpers/workspace-scope';

export const runtime = 'nodejs';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CCY_MAX = 16;

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;

  const { id: idStr } = await ctx.params;
  const id = Number(idStr);
  if (!Number.isFinite(id) || id <= 0) return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });

  const found = await prisma.treasuryTransfer.findUnique({ where: { id } });
  const { row, guard } = await assertRowOwnership(gate, found);
  if (guard) return guard;
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const data: {
    amountOut?: number;
    amountIn?: number;
    currencyOut?: string;
    currencyIn?: string;
    fee?: number | null;
    feeCurrency?: string | null;
    rate?: number | null;
    date?: Date;
    note?: string | null;
  } = {};

  if (body?.amountOut !== undefined) {
    const v = positiveAmount(body.amountOut);
    if (v === null) return NextResponse.json({ ok: false, error: 'amountOut must be positive finite' }, { status: 400 });
    data.amountOut = v;
  }
  if (body?.amountIn !== undefined) {
    const v = positiveAmount(body.amountIn);
    if (v === null) return NextResponse.json({ ok: false, error: 'amountIn must be positive finite' }, { status: 400 });
    data.amountIn = v;
  }
  if (typeof body?.currencyOut === 'string') data.currencyOut = body.currencyOut.trim().toUpperCase().slice(0, CCY_MAX);
  if (typeof body?.currencyIn === 'string') data.currencyIn = body.currencyIn.trim().toUpperCase().slice(0, CCY_MAX);

  // fee: null = xoá phí; số = cập nhật (bắt buộc feeCurrency đi kèm).
  if (body?.fee === null) {
    data.fee = null;
    data.feeCurrency = null;
  } else if (body?.fee !== undefined) {
    const v = positiveAmount(body.fee);
    if (v === null) return NextResponse.json({ ok: false, error: 'fee must be positive finite (or null)' }, { status: 400 });
    data.fee = v;
    const cur = String(body?.feeCurrency ?? '').trim().toUpperCase().slice(0, CCY_MAX);
    if (!cur) return NextResponse.json({ ok: false, error: 'feeCurrency required when fee provided' }, { status: 400 });
    data.feeCurrency = cur;
  }

  // rate: null = xoá tỷ giá (chỉ hợp lệ nếu final currencyOut == currencyIn).
  if (body?.rate === null) data.rate = null;
  else if (body?.rate !== undefined) {
    const v = positiveAmount(body.rate);
    if (v === null) return NextResponse.json({ ok: false, error: 'rate must be positive finite (or null)' }, { status: 400 });
    data.rate = v;
  }

  if (body?.date !== undefined) {
    const dateStr = String(body.date);
    if (!DATE_RE.test(dateStr) && Number.isNaN(new Date(dateStr).getTime())) {
      return NextResponse.json({ ok: false, error: 'date must be a valid ISO date' }, { status: 400 });
    }
    data.date = DATE_RE.test(dateStr) ? new Date(`${dateStr}T00:00:00Z`) : new Date(dateStr);
  }
  if (body?.note !== undefined) data.note = body.note != null ? String(body.note).slice(0, 500) : null;

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ ok: false, error: 'no fields to update' }, { status: 400 });
  }

  // Kiểm ràng buộc rate ↔ currency sau khi merge với row hiện tại.
  const nextOut = data.currencyOut ?? row.currencyOut;
  const nextIn = data.currencyIn ?? row.currencyIn;
  const nextRate = data.rate !== undefined ? data.rate : row.rate ? Number(row.rate) : null;
  if (nextOut !== nextIn && (nextRate === null || !Number.isFinite(nextRate))) {
    return NextResponse.json({ ok: false, error: 'rate required when currencyOut != currencyIn' }, { status: 400 });
  }
  if (nextOut === nextIn && nextRate !== null) {
    return NextResponse.json({ ok: false, error: 'rate must be null when currencyOut == currencyIn' }, { status: 400 });
  }

  const updated = await prisma.treasuryTransfer.update({
    where: { id },
    data,
    include: {
      fromAccount: { select: { id: true, kind: true, name: true } },
      toAccount: { select: { id: true, kind: true, name: true } },
    },
  });
  return NextResponse.json({ ok: true, row: updated });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;

  const { id: idStr } = await ctx.params;
  const id = Number(idStr);
  if (!Number.isFinite(id) || id <= 0) return NextResponse.json({ ok: false, error: 'invalid id' }, { status: 400 });

  const found = await prisma.treasuryTransfer.findUnique({ where: { id } });
  const { row, guard } = await assertRowOwnership(gate, found);
  if (guard) return guard;
  if (!row) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });

  await prisma.treasuryTransfer.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
