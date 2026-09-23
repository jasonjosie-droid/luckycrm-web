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
import { checkApiRole, hasAtLeast, type Role } from '@/lib/auth';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { profitSplitRepo } from '@/lib/treasury';
import { positiveAmount } from '@/lib/money-safety';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

const WRITE_MIN: Role = 'FOUNDER'; // D114 · D40 · D85

// K14z-γ-1b · V4 · D168 · thay requireFounderPlus local bằng checkApiRole('FOUNDER').
// SYSTEM role-tier bypass vẫn trong hasWsRole nội bộ checkApiRole (Block 2b). Sau
// gate vẫn cần writeWorkspaceId cho scope repo query — active ws hiệu dụng của
// session (D464 · Block 2a: elevated cũng lấy effective ws đã validate, KHÔNG còn
// fallback system-root; writeWorkspaceId THROW nếu không có active ws).

export async function GET(req: Request) {
  const guard = await checkApiRole('FOUNDER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const workspaceId = await writeWorkspaceId(session);
  const url = new URL(req.url);
  const month = url.searchParams.get('month') || undefined;
  const rows = await profitSplitRepo.list({ workspaceId, month });
  return NextResponse.json({ ok: true, rows });
}

export async function POST(req: Request) {
  const guard = await checkApiRole('FOUNDER');
  if (guard instanceof Response) return guard;
  const session = guard;
  const workspaceId = await writeWorkspaceId(session);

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
    where: { workspaceId, userId: contributorUserId },
    select: { role: true },
  });
  if (!membership || !hasAtLeast(membership.role, WRITE_MIN)) {
    return NextResponse.json({ ok: false, error: 'contributor must be FOUNDER+ of this workspace' }, { status: 400 });
  }

  const created = await profitSplitRepo.create({
    workspaceId,
    month,
    contributorUserId,
    amount,
    toCapital,
    note: body?.note ? String(body.note) : null,
    createdById: session.sub,
  });
  return NextResponse.json({ ok: true, row: created });
}
