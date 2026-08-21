// K4 · FUND v2 (D114 · D69 · D114f · 17/08) — API góp quỹ.
//
// D114: contributor bỏ hẳn (text tự do đẻ lỗi chính tả). Nhận contributorUserId
// (soft FK), server BẮT BUỘC kiểm user đó là FOUNDER+ của workspace đang đứng
// (Membership.role='FOUNDER'). Client chỉ đỡ ma sát, KHÔNG phải cổng (D99 vế 1).
//
// D45: đọc Membership.role qua workspaceId hiệu dụng — KHÔNG đọc User.role
// (K6 đang nợ gộp hai nguồn). Nguồn RBAC = Membership.

import { NextResponse } from 'next/server';
import { requireSession, hasAtLeast, type Role } from '@/lib/auth';
import { requireTreasuryWrite, requireTreasuryRead } from '@/lib/rbac-gate';
import { scopeWorkspaceId, writeWorkspaceId } from '@/lib/ws-scope';
import { fundRepo } from '@/lib/treasury';
import { positiveAmount } from '@/lib/money-safety';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

const CONTRIB_MIN: Role = 'FOUNDER'; // D114 · người góp phải là FOUNDER+ workspace hiện tại

export async function GET(req: Request) {
  const session = await requireSession();
  // K4c · D118 · sàn ĐỌC sổ quỹ = LEADER+ (khai một chỗ ở rbac-gate.ts).
  // K6-α V2 · require* trả Response trực tiếp (§2.3).
  const guard = await requireTreasuryRead(session);
  if (guard instanceof Response) return guard;
  const url = new URL(req.url);
  const contribParam = url.searchParams.get('contributorUserId');
  const contributorUserId = contribParam ? Number(contribParam) : undefined;
  const rows = await fundRepo.list({
    workspaceId: await scopeWorkspaceId(session),
    dateFrom: url.searchParams.get('from') || undefined,
    dateTo: url.searchParams.get('to') || undefined,
    contributorUserId: Number.isFinite(contributorUserId) ? contributorUserId : undefined,
  });
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: Request) {
  const session = await requireSession();
  // K6-α V2 · require* trả Response trực tiếp (§2.3).
  const guard = await requireTreasuryWrite(session);
  if (guard instanceof Response) return guard;
  const body = await req.json().catch(() => ({}));

  // Bắt buộc: date + amount + contributorUserId
  const rawUid = body?.contributorUserId;
  const contributorUserId = rawUid == null ? null : Number(rawUid);
  if (!body?.date || body?.amount == null || contributorUserId == null || !Number.isFinite(contributorUserId)) {
    return NextResponse.json({ ok: false, error: 'date + amount + contributorUserId required' }, { status: 400 });
  }

  const amount = positiveAmount(body.amount);
  if (amount === null) return NextResponse.json({ ok: false, error: 'amount must be a positive finite number' }, { status: 400 });
  const rateUsd = body.rateUsd != null ? positiveAmount(body.rateUsd) : null;
  if (body.rateUsd != null && rateUsd === null) return NextResponse.json({ ok: false, error: 'rateUsd must be a positive finite number' }, { status: 400 });

  // D114 · kiểm SERVER: contributorUserId phải là FOUNDER+ của workspace đang ghi.
  const workspaceId = await writeWorkspaceId(session);
  if (workspaceId == null) return NextResponse.json({ ok: false, error: 'workspace resolution failed' }, { status: 400 });
  const membership = await prisma.membership.findFirst({
    where: { workspaceId, userId: contributorUserId },
    select: { role: true },
  });
  if (!membership || !hasAtLeast(membership.role, CONTRIB_MIN)) {
    return NextResponse.json({ ok: false, error: 'contributor must be FOUNDER+ of this workspace (D114)' }, { status: 400 });
  }

  const created = await fundRepo.create({
    date: String(body.date),
    amount,
    currency: body.currency ? String(body.currency) : undefined,
    contributorUserId,
    rateUsd,
    note: body.note ? String(body.note) : null,
    workspaceId,
    createdById: session.sub,
  });
  return NextResponse.json({ ok: true, row: created });
}
