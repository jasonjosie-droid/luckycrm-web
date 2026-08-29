import { NextResponse } from 'next/server';
import { requireSession, checkApiRole, hasWsRole } from '@/lib/auth';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { checkFounderPowerApi } from '@/lib/founder-powers-server';
import { requireTreasuryRead } from '@/lib/rbac-gate';
import { expenseRepo } from '@/lib/treasury';
import { prisma } from '@/lib/db';
import { positiveAmount } from '@/lib/money-safety';
import { invalidateDashboardBroad } from '@/lib/dashboard/cache-invalidator';
// K3a-ACT-CORE · D308 (2026-08-29) — nhật ký EXPENSE_CREATE (dòng tiền · PLAN §5-K3a).
import { emitActivity } from '@/lib/activity/emit';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  // K4c · D118 · sàn ĐỌC sổ quỹ = LEADER+ (khai một chỗ, cấm gõ 'LEADER' ở đây).
  // K6-α V2 · require* trả Response trực tiếp (§2.3).
  const guard = await requireTreasuryRead(session);
  if (guard instanceof Response) return guard;
  const url = new URL(req.url);
  const rows = await expenseRepo.list({
    workspaceId: await scopeWorkspaceId(session),
    dateFrom: url.searchParams.get('from') || undefined,
    dateTo: url.searchParams.get('to') || undefined,
    category: url.searchParams.get('category') || undefined,
    affiliateOfferId: url.searchParams.get('affiliateOfferId') ? Number(url.searchParams.get('affiliateOfferId')) : undefined,
  });
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: Request) {
  const guard = await checkApiRole('STAFF');
  if (guard instanceof Response) return guard;
  const session = guard;
  // audit-wave-2 F-16: LEADER+ auto-pass; STAFF needs treasury.expense.create power.
  if (!session.isSystem && !await hasWsRole(session, 'LEADER')) {
    const gate = await checkFounderPowerApi('treasury.expense.create');
    if (gate instanceof Response) return gate;
  }
  const body = await req.json().catch(() => ({}));
  if (!body?.date || body?.amount == null || !body?.category || !body?.description || !body?.paidBy) {
    return NextResponse.json({ ok: false, error: 'date+amount+category+description+paidBy required' }, { status: 400 });
  }
  // H1 fix: reject negative/NaN. A negative expense would decrease reported
  // expenses in cashFlowSummary, inflating the net balance.
  const amount = positiveAmount(body.amount);
  if (amount === null) return NextResponse.json({ ok: false, error: 'amount must be a positive finite number' }, { status: 400 });
  const amountUsd = body.amountUsd != null ? positiveAmount(body.amountUsd) : null;
  if (body.amountUsd != null && amountUsd === null) return NextResponse.json({ ok: false, error: 'amountUsd must be a positive finite number' }, { status: 400 });
  const rateUsd = body.rateUsd != null ? positiveAmount(body.rateUsd) : null;
  if (body.rateUsd != null && rateUsd === null) return NextResponse.json({ ok: false, error: 'rateUsd must be a positive finite number' }, { status: 400 });
  // K4c · D117 · SOFT FK paidByUserId (khuôn D114 · fund route).
  const paidByUserId = body.paidByUserId != null ? Number(body.paidByUserId) : null;
  const isPersonalAdvance = Boolean(body.isPersonalAdvance);
  // K5a · D30b · D117(c) · cờ VUÔNG GÓC — server đọc RIÊNG, CẤM gộp vào biểu thức
  // cùng isPersonalAdvance (một khoản ứng cá nhân có thể đồng thời là đầu tư tài sản).
  const excludeFromFund = Boolean(body.excludeFromFund);
  // D30b · Lương KHÔNG được loại trừ (server chốt — client đỡ ma sát).
  if (excludeFromFund && String(body.category).trim().toLowerCase() === 'lương') {
    return NextResponse.json({ ok: false, error: 'Lương KHÔNG được loại trừ khỏi quỹ (D30b)' }, { status: 400 });
  }
  const writeWsId = await writeWorkspaceId(session);
  if (isPersonalAdvance) {
    // D117(a) · tick ⇒ khoản này SUY vào Quỹ Giữ của paidByUserId. Bắt buộc có id.
    if (!Number.isFinite(paidByUserId) || paidByUserId == null) {
      return NextResponse.json({ ok: false, error: 'paidByUserId required when isPersonalAdvance=true (D117)' }, { status: 400 });
    }
    // D116(b) · ô chọn ai ứng chỉ liệt kê FOUNDER+; server kiểm lại (D99 vế 1 · khuôn fund route).
    if (writeWsId == null) {
      return NextResponse.json({ ok: false, error: 'workspace required to record personal advance' }, { status: 400 });
    }
    const founderCheck = await prisma.membership.findFirst({
      where: { workspaceId: writeWsId, userId: paidByUserId, role: 'FOUNDER' },
      select: { userId: true },
    });
    if (!founderCheck) {
      return NextResponse.json({ ok: false, error: 'paidByUserId must be FOUNDER+ of this workspace (D117 · D114)' }, { status: 400 });
    }
  }
  const created = await expenseRepo.create({
    date: String(body.date),
    category: String(body.category),
    description: String(body.description),
    amount,
    currency: body.currency ? String(body.currency) : undefined,
    amountUsd,
    rateUsd,
    paidBy: String(body.paidBy),
    paidByUserId,
    isPersonalAdvance,
    excludeFromFund,
    affiliateOfferId: body.affiliateOfferId ? Number(body.affiliateOfferId) : null,
    note: body.note ? String(body.note) : null,
    workspaceId: writeWsId,
    createdById: session.sub,
  });
  // Dashboard v1 patch P13 · new expense changes W13 chips + W5 netProfit.
  invalidateDashboardBroad();
  // K3a-ACT-CORE · D308 — ghi 1 dòng ActivityEvent EXPENSE_CREATE. actorUserId
  // LOOKUP từ session.sub (D308 GUARD b) · workspaceId từ writeWsId đã resolve
  // server-side (không lấy từ body). Payload whitelist: category+amount+currency
  // — CẤM đưa description/note (có thể chứa PII/secret · EV-02 · D296).
  if (writeWsId != null) {
    try {
      await emitActivity(session, {
        workspaceId: writeWsId,
        kind: 'EXPENSE_CREATE',
        targetKind: 'expense',
        targetRef: String(created?.id ?? ''),
        payload: { category: String(body.category), amount, currency: body.currency ? String(body.currency) : null },
      });
    } catch { /* non-fatal */ }
  }
  return NextResponse.json({ ok: true, row: created });
}
