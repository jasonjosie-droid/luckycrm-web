// K9a · ĐỐI SOÁT KÝ QUỸ · API `/api/treasury/custody` (D32 · D40 · D42 · D90 · §K.2)
//
// GET  — LEADER+ (khuôn `requireTreasuryRead` · D118) — liệt kê snapshot của
//        workspace hiện tại, filter theo periodKey nếu có.
// POST — FOUNDER+ (khuôn `requireCustodyWrite` · D40) — UPSERT theo khoá
//        (workspaceId, periodKey, custodyKind, custodyName, currencyId).
//        Đổi số dư = update dòng cùng khoá, KHÔNG đẻ dòng thứ hai (khuôn K4c
//        personal advance · @@unique bắt tại DB).
//
// Ranh giới với K9b (đọc kỹ để không lấn):
//   K9a = SỔ NHẬP TAY per (nơi giữ × kỳ). Prompt §K9a DỪNG-báo-MASTER nếu phải
//   dựng TreasuryAccount — đó là K9b. custodyKind + custodyName ở đây là TEXT
//   TỰ DO (D41 danh sách MỞ · D90 CẤM CHECK constraint).

import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { requireTreasuryRead, requireCustodyWrite } from '@/lib/rbac-gate';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { prisma } from '@/lib/db';
import { positiveAmount } from '@/lib/money-safety';

export const runtime = 'nodejs';

const PERIOD_RE = /^\d{4}-\d{2}$/;
const CUSTODY_NAME_MAX = 120;

export async function GET(req: Request) {
  const session = await requireSession();
  // K6-α V2 · require* trả Response trực tiếp (§2.3).
  const guard = await requireTreasuryRead(session);
  if (guard instanceof Response) return guard;

  const url = new URL(req.url);
  const periodKey = url.searchParams.get('periodKey');
  const ws = await scopeWorkspaceId(session);

  const rows = await prisma.custodyBalanceSnapshot.findMany({
    where: {
      // RULE-2 · scopeWorkspaceId trả -1 fail-safe nếu resolve fail ⇒ auto-0-row.
      ...(ws !== undefined ? { workspaceId: ws } : {}),
      ...(periodKey && PERIOD_RE.test(periodKey) ? { periodKey } : {}),
    },
    include: { currency: { select: { id: true, code: true, decimals: true } } },
    orderBy: [{ periodKey: 'desc' }, { custodyKind: 'asc' }, { custodyName: 'asc' }],
  });
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: Request) {
  const session = await requireSession();
  // D40 · FOUNDER+ · định giá số dư quyết định `(h) THẤT THOÁT` per workspace.
  // K6-α V2 · require* trả Response trực tiếp (§2.3).
  const guard = await requireCustodyWrite(session);
  if (guard instanceof Response) return guard;

  const body = await req.json().catch(() => ({}));
  const periodKey = String(body?.periodKey ?? '');
  if (!PERIOD_RE.test(periodKey)) {
    return NextResponse.json({ ok: false, error: 'periodKey must be "YYYY-MM"' }, { status: 400 });
  }
  const custodyKind = String(body?.custodyKind ?? '').trim().slice(0, 32);
  const custodyName = String(body?.custodyName ?? '').trim().slice(0, CUSTODY_NAME_MAX);
  if (!custodyKind) return NextResponse.json({ ok: false, error: 'custodyKind required' }, { status: 400 });
  if (!custodyName) return NextResponse.json({ ok: false, error: 'custodyName required' }, { status: 400 });

  // D142c · KHUÔN `number | null` · amount phải dương finite (khớp positiveAmount
  // của money-safety). CẤM `?? 0` — thiếu = lỗi rõ, không phải im lặng cho qua.
  const amount = positiveAmount(body?.amount);
  if (amount === null) {
    return NextResponse.json({ ok: false, error: 'amount must be a positive finite number' }, { status: 400 });
  }

  const currencyId = Number(body?.currencyId);
  if (!Number.isFinite(currencyId) || currencyId <= 0) {
    return NextResponse.json({ ok: false, error: 'currencyId required' }, { status: 400 });
  }
  const currency = await prisma.currency.findUnique({ where: { id: currencyId }, select: { id: true, active: true } });
  if (!currency || !currency.active) {
    return NextResponse.json({ ok: false, error: 'currency not found or inactive' }, { status: 400 });
  }

  const note = body?.note != null ? String(body.note).slice(0, 500) : null;

  const workspaceId = await writeWorkspaceId(session);
  if (workspaceId == null) {
    return NextResponse.json({ ok: false, error: 'workspace resolution failed' }, { status: 400 });
  }

  // UPSERT theo khoá @@unique — đổi số dư ⇒ update dòng cùng khoá; nơi giữ mới ⇒ tạo mới.
  const row = await prisma.custodyBalanceSnapshot.upsert({
    where: {
      workspaceId_periodKey_custodyKind_custodyName_currencyId: {
        workspaceId,
        periodKey,
        custodyKind,
        custodyName,
        currencyId,
      },
    },
    create: {
      workspaceId,
      periodKey,
      custodyKind,
      custodyName,
      amount,
      currencyId,
      note,
      enteredByUserId: session.sub,
    },
    update: {
      amount,
      note,
      enteredByUserId: session.sub,
    },
    include: { currency: { select: { id: true, code: true, decimals: true } } },
  });

  return NextResponse.json({ ok: true, row });
}
