// K7c-α · V4c · D131c · POST /api/aos-sheet/confirm
//
// Đóng dấu vân tay + lưu `Workspace.sheetId` — CHỈ khi Founder xác nhận tường
// minh rằng đây là BẢN COPY (không phải AOS thật).  Nhận `confirmed:true`
// trong body — thiếu ⇒ 400. Preview KHÔNG bật ghi (D131c); route này mới bật.
//
// Guard `(c)` mở rộng: đường ghi (writer.ts `writeToSheet`) đọc-so dấu vân tay
// TRƯỚC mỗi lần ghi — có sheetId ở Workspace nhưng chưa đóng dấu vân tay là
// không đủ; route này đảm bảo cả hai đi đôi.

import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { extractSheetId, getSheetsClient } from '@/lib/aos-sheet/auth';
import { stampFingerprint } from '@/lib/aos-sheet/fingerprint';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;
  const session = gate;

  const body = (await req.json().catch(() => ({}))) as {
    url?: unknown;
    confirmed?: unknown;
  };
  if (body.confirmed !== true) {
    return NextResponse.json(
      { ok: false, error: 'not-confirmed', message: 'Cần xác nhận tường minh (D131c): body phải có `confirmed: true`' },
      { status: 400 },
    );
  }
  const url = typeof body.url === 'string' ? body.url : '';
  const sheetId = extractSheetId(url);
  if (!sheetId) {
    return NextResponse.json({ ok: false, error: 'invalid-url' }, { status: 400 });
  }

  const eff = await resolveEffectiveWorkspaceId(session);
  const workspaceId = eff.wsId;
  if (!workspaceId) {
    return NextResponse.json({ ok: false, error: 'no-active-workspace' }, { status: 400 });
  }

  // D107 lớp 3 · UNIQUE: chặn ở DB. Prisma raise P2002 khi trùng — bắt tường minh.
  const conflict = await prisma.workspace.findFirst({
    where: { sheetId, NOT: { id: workspaceId } },
    select: { id: true, name: true },
  });
  if (conflict) {
    return NextResponse.json(
      {
        ok: false,
        error: 'sheet-already-linked',
        message: `File này đang gắn với workspace "${conflict.name}"`,
      },
      { status: 409 },
    );
  }

  const sheets = getSheetsClient('write');
  try {
    // Đóng dấu vân tay TRƯỚC khi lưu sheetId — nếu Google từ chối (không có
    // quyền write), Workspace không bị lưu link chết.
    await stampFingerprint(sheets, sheetId, workspaceId);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/PERMISSION_DENIED|permission/i.test(message)) {
      return NextResponse.json(
        {
          ok: false,
          error: 'no-permission',
          message: 'Robot chưa có quyền GHI. Kiểm tra đã share với quyền Editor chưa.',
        },
        { status: 403 },
      );
    }
    return NextResponse.json(
      { ok: false, error: 'stamp-failed', message },
      { status: 500 },
    );
  }

  // K7c-γ · V2 · D128c — set cờ đổi link + reset dismissedAt trong CÙNG một
  // update. Lần ĐẦU liên kết (currentSheetId == null) KHÔNG phải "đổi", KHÔNG
  // bật cảnh báo — bật ở đây là dạy người dùng bỏ qua dải đỏ. Cùng liên kết
  // sheetId cũ (dán lại chính link đang có) cũng KHÔNG bật.
  const currentRow = await prisma.workspace.findUnique({
    where: { id: workspaceId },
    select: { sheetId: true },
  });
  const currentSheetId = currentRow?.sheetId ?? null;
  const isLinkChange = currentSheetId != null && currentSheetId !== sheetId;

  await prisma.workspace.update({
    where: { id: workspaceId },
    data: isLinkChange
      ? {
          sheetId,
          sheetLinkChangedAt: new Date(),
          sheetLinkAlertDismissedAt: null,
        }
      : { sheetId },
  });

  return NextResponse.json({ ok: true, sheetId, workspaceId, linkChanged: isLinkChange });
}
