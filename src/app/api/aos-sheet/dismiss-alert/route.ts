// K7c-γ · V2 · POST /api/aos-sheet/dismiss-alert · D128c
//
// Nút X trên dải đỏ "đã đổi link Sheet" ⇒ ghi `sheetLinkAlertDismissedAt =
// now` vào Workspace. Cửa ghi CỜ TẮT CẢNH BÁO là FOUNDER+ (D128b · dán
// link + tắt cảnh báo đều FOUNDER+; nếu để LEADER tắt được thì cảnh báo
// mất ý nghĩa "chỉ Founder mới thấy dấu vết đổi link").
//
// 🟥 Cờ SỐNG trong DB — CẤM useState/sessionStorage/localStorage/timer
// (D128c: "bấm X mới tắt" ⇒ phải sống qua tải lại trang · chỉ DB đáp ứng).

import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST() {
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;
  const session = gate;

  const eff = await resolveEffectiveWorkspaceId(session);
  const workspaceId = eff.wsId;
  if (!workspaceId) {
    return NextResponse.json({ ok: false, error: 'no-active-workspace' }, { status: 400 });
  }

  await prisma.workspace.update({
    where: { id: workspaceId },
    data: { sheetLinkAlertDismissedAt: new Date() },
  });

  return NextResponse.json({ ok: true });
}
