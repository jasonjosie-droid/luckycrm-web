// K4 · FUND v2 · M10 · POST/GET ProfitSplit (D38 · D72 · D114f).
//
// Chia lãi THÁNG × NGƯỜI. Quyền tạo/sửa: FOUNDER+ (cùng bậc D40 số dư đại lý
// nhập tay · D85 tick N dòng bán) — đây là cửa ĐỊNH GIÁ TIỀN (D30a · §N6).
// Cao hơn hàng xóm cùng trang (nhập hoa hồng = LEADER, treasury write = LEADER).
//
// Kiểm SERVER (D99 vế 1): contributorUserId phải là FOUNDER+ của workspace ghi.
// amount = VNĐ (Jason chốt 17/08 PASS ACK 5.3 · không currencyId).
//
// 🟥 D114f: KHÔNG tự sinh dòng FundContribution khi toCapital=true — vốn góp là
// SỐ SUY RA qua fund-holdings.mjs (LUẬT MẸ · hai nguồn cho 1 số).

import { NextResponse } from 'next/server';
import { requireSession, hasAtLeast, type Role } from '@/lib/auth';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { profitSplitRepo } from '@/lib/treasury';
import { positiveAmount } from '@/lib/money-safety';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

const WRITE_MIN: Role = 'FOUNDER'; // D114 · D40 · D85

async function requireFounderPlus(session: Awaited<ReturnType<typeof requireSession>>): Promise<{ allowed: true; workspaceId: number } | { allowed: false; status: number; error: string }> {
  const workspaceId = await writeWorkspaceId(session);
  if (workspaceId == null) return { allowed: false, status: 400, error: 'workspace resolution failed' };
  if (session.isSystem) return { allowed: true, workspaceId };
  const membership = await prisma.membership.findFirst({
    where: { workspaceId, userId: session.sub },
    select: { role: true },
  });
  if (!membership || !hasAtLeast(membership.role, WRITE_MIN)) {
    return { allowed: false, status: 403, error: `${WRITE_MIN}+ required to manage profit splits (D114)` };
  }
  return { allowed: true, workspaceId };
}

export async function GET(req: Request) {
  const session = await requireSession();
  const gate = await requireFounderPlus(session);
  if (!gate.allowed) return NextResponse.json({ ok: false, error: gate.error }, { status: gate.status });
  const url = new URL(req.url);
  const month = url.searchParams.get('month') || undefined;
  const rows = await profitSplitRepo.list({ workspaceId: gate.workspaceId, month });
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: Request) {
  const session = await requireSession();
  const gate = await requireFounderPlus(session);
  if (!gate.allowed) return NextResponse.json({ ok: false, error: gate.error }, { status: gate.status });

  const body = await req.json().catch(() => ({}));
  const contributorUserId = body?.contributorUserId == null ? null : Number(body.contributorUserId);
  const month = typeof body?.month === 'string' ? body.month.trim() : '';
  const toCapital = Boolean(body?.toCapital);
  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ ok: false, error: 'month required · YYYY-MM' }, { status: 400 });
  }
  if (contributorUserId == null || !Number.isFinite(contributorUserId)) {
    return NextResponse.json({ ok: false, error: 'contributorUserId required' }, { status: 400 });
  }
  const amount = positiveAmount(body?.amount);
  if (amount == null) {
    return NextResponse.json({ ok: false, error: 'amount must be a positive finite number' }, { status: 400 });
  }

  // D114 kiểm SERVER: người nhận chia lãi phải là FOUNDER+ workspace này.
  const membership = await prisma.membership.findFirst({
    where: { workspaceId: gate.workspaceId, userId: contributorUserId },
    select: { role: true },
  });
  if (!membership || !hasAtLeast(membership.role, WRITE_MIN)) {
    return NextResponse.json({ ok: false, error: 'contributor must be FOUNDER+ of this workspace (D114)' }, { status: 400 });
  }

  const created = await profitSplitRepo.create({
    workspaceId: gate.workspaceId,
    month,
    contributorUserId,
    amount,
    toCapital,
    note: body?.note ? String(body.note) : null,
    createdById: session.sub,
  });
  return NextResponse.json({ ok: true, row: created });
}
