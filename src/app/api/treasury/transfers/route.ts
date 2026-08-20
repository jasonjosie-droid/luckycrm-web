// K9b · SỔ KÝ QUỸ 2 CHÂN · API `/api/treasury/transfers` (D32 · D40 · D42 · §K.2)
//
// GET  — checkApiRole('LEADER') — liệt kê transfer theo period (?periodKey=YYYY-MM
//        HOẶC ?from=YYYY-MM-DD&to=YYYY-MM-DD; không truyền = 90 ngày gần nhất).
// POST — checkApiRole('FOUNDER') — tạo mới 2-chân (fromAccount + toAccount ± phí ± rate).
//
// D42 · phí 2 dạng: (a) fee + feeCurrency = tách khoản khi biết; (b) NULL = chỉ
//       tổng chênh lệch, phí suy từ compute-fx-diff.mjs.
// D99·D100c · fromAccountId + toAccountId phải thuộc CÙNG workspace (không chuyển
//             tiền chéo tenant).

import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';
import { positiveAmount } from '@/lib/money-safety';

export const runtime = 'nodejs';

const PERIOD_RE = /^\d{4}-\d{2}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const CCY_MAX = 16;

export async function GET(req: Request) {
  const gate = await checkApiRole('LEADER');
  if (gate instanceof Response) return gate;

  const url = new URL(req.url);
  const periodKey = url.searchParams.get('periodKey');
  const fromStr = url.searchParams.get('from');
  const toStr = url.searchParams.get('to');
  const ws = await scopeWorkspaceId(gate);

  let dateFilter: { gte?: Date; lte?: Date } | undefined;
  if (periodKey && PERIOD_RE.test(periodKey)) {
    const [y, m] = periodKey.split('-').map(Number);
    dateFilter = {
      gte: new Date(Date.UTC(y, m - 1, 1)),
      lte: new Date(Date.UTC(y, m, 0, 23, 59, 59, 999)),
    };
  } else if (fromStr && DATE_RE.test(fromStr) && toStr && DATE_RE.test(toStr)) {
    dateFilter = { gte: new Date(`${fromStr}T00:00:00Z`), lte: new Date(`${toStr}T23:59:59.999Z`) };
  } else {
    const to = new Date();
    const from = new Date(to.getTime() - 90 * 24 * 60 * 60 * 1000);
    dateFilter = { gte: from, lte: to };
  }

  const rows = await prisma.treasuryTransfer.findMany({
    where: {
      ...(ws !== undefined ? { workspaceId: ws } : {}),
      ...(dateFilter ? { date: dateFilter } : {}),
    },
    include: {
      fromAccount: { select: { id: true, kind: true, name: true } },
      toAccount: { select: { id: true, kind: true, name: true } },
    },
    orderBy: [{ date: 'desc' }, { id: 'desc' }],
  });
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: Request) {
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;

  const body = await req.json().catch(() => ({}));

  const fromAccountId = Number(body?.fromAccountId);
  const toAccountId = Number(body?.toAccountId);
  if (!Number.isFinite(fromAccountId) || fromAccountId <= 0) {
    return NextResponse.json({ ok: false, error: 'fromAccountId required' }, { status: 400 });
  }
  if (!Number.isFinite(toAccountId) || toAccountId <= 0) {
    return NextResponse.json({ ok: false, error: 'toAccountId required' }, { status: 400 });
  }
  if (fromAccountId === toAccountId) {
    return NextResponse.json({ ok: false, error: 'fromAccountId and toAccountId must differ' }, { status: 400 });
  }

  const amountOut = positiveAmount(body?.amountOut);
  if (amountOut === null) return NextResponse.json({ ok: false, error: 'amountOut must be positive finite' }, { status: 400 });
  const amountIn = positiveAmount(body?.amountIn);
  if (amountIn === null) return NextResponse.json({ ok: false, error: 'amountIn must be positive finite' }, { status: 400 });

  const currencyOut = String(body?.currencyOut ?? '').trim().toUpperCase().slice(0, CCY_MAX);
  const currencyIn = String(body?.currencyIn ?? '').trim().toUpperCase().slice(0, CCY_MAX);
  if (!currencyOut) return NextResponse.json({ ok: false, error: 'currencyOut required' }, { status: 400 });
  if (!currencyIn) return NextResponse.json({ ok: false, error: 'currencyIn required' }, { status: 400 });

  // D42 · fee optional; nếu có phải positive finite + có feeCurrency.
  let fee: number | null = null;
  let feeCurrency: string | null = null;
  if (body?.fee != null) {
    fee = positiveAmount(body.fee);
    if (fee === null) return NextResponse.json({ ok: false, error: 'fee must be positive finite (or omit)' }, { status: 400 });
    feeCurrency = String(body?.feeCurrency ?? '').trim().toUpperCase().slice(0, CCY_MAX) || null;
    if (!feeCurrency) return NextResponse.json({ ok: false, error: 'feeCurrency required when fee provided' }, { status: 400 });
  }

  // rate NULL nếu currencyOut == currencyIn; ngược lại BẮT BUỘC positive.
  let rate: number | null = null;
  if (currencyOut !== currencyIn) {
    rate = positiveAmount(body?.rate);
    if (rate === null) {
      return NextResponse.json({ ok: false, error: 'rate required when currencyOut != currencyIn' }, { status: 400 });
    }
  } else if (body?.rate != null) {
    // Nhập rate cho same-currency là vô nghĩa · từ chối để tránh silent-drop.
    return NextResponse.json({ ok: false, error: 'rate must be omitted when currencyOut == currencyIn' }, { status: 400 });
  }

  const dateStr = String(body?.date ?? '');
  if (!DATE_RE.test(dateStr) && Number.isNaN(new Date(dateStr).getTime())) {
    return NextResponse.json({ ok: false, error: 'date must be a valid ISO date' }, { status: 400 });
  }
  const date = DATE_RE.test(dateStr) ? new Date(`${dateStr}T00:00:00Z`) : new Date(dateStr);

  const note = body?.note != null ? String(body.note).slice(0, 500) : null;

  const workspaceId = await writeWorkspaceId(gate);
  if (workspaceId == null) {
    return NextResponse.json({ ok: false, error: 'workspace resolution failed' }, { status: 400 });
  }

  // Verify 2 account cùng workspace (chống chuyển tiền chéo tenant).
  const accounts = await prisma.treasuryAccount.findMany({
    where: { id: { in: [fromAccountId, toAccountId] } },
    select: { id: true, workspaceId: true, active: true },
  });
  if (accounts.length !== 2) return NextResponse.json({ ok: false, error: 'account(s) not found' }, { status: 404 });
  for (const acc of accounts) {
    if (acc.workspaceId !== workspaceId) {
      // Opaque 404 khuôn K9a.
      return NextResponse.json({ ok: false, error: 'account(s) not found' }, { status: 404 });
    }
  }

  const row = await prisma.treasuryTransfer.create({
    data: {
      workspaceId,
      fromAccountId,
      toAccountId,
      amountOut,
      currencyOut,
      amountIn,
      currencyIn,
      fee,
      feeCurrency,
      rate,
      date,
      note,
    },
    include: {
      fromAccount: { select: { id: true, kind: true, name: true } },
      toAccount: { select: { id: true, kind: true, name: true } },
    },
  });
  return NextResponse.json({ ok: true, row });
}
