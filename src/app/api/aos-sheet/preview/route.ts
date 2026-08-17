// K7c-α · V4c · D131c · D107 lớp 1 · POST /api/aos-sheet/preview
//
// Dán link ⇒ LKCRM ĐỌC TRƯỚC và HIỆN RA cái nó thấy:
//   - Danh sách tên sheet
//   - Đã có dấu vân tay của workspace này chưa · dấu vân tay của workspace khác
//   - Có dấu hiệu ProjectOS đang dùng file này không (cảnh báo mạnh)
//   - Kiểm header sheet Funds khớp không
//
// 🟥 Route này KHÔNG đóng dấu, KHÔNG lưu sheetId, KHÔNG bật ghi.
// Bật ghi chỉ xảy ra khi Founder gọi `/api/aos-sheet/confirm` với xác nhận
// tường minh (D131c · luật V4c). Guard `(c)` mở rộng.

import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { extractSheetId, getSheetsClient } from '@/lib/aos-sheet/auth';
import { readFingerprint, detectProjectOsSignal } from '@/lib/aos-sheet/fingerprint';
import { checkFundsHeader } from '@/lib/aos-sheet/preflight';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;
  const session = gate;

  const body = (await req.json().catch(() => ({}))) as { url?: unknown };
  const url = typeof body.url === 'string' ? body.url : '';
  const sheetId = extractSheetId(url);
  if (!sheetId) {
    return NextResponse.json(
      { ok: false, error: 'invalid-url: dán link Google Sheets hợp lệ' },
      { status: 400 },
    );
  }

  const eff = await resolveEffectiveWorkspaceId(session);
  const workspaceId = eff.wsId;
  if (!workspaceId) {
    return NextResponse.json(
      { ok: false, error: 'no-active-workspace' },
      { status: 400 },
    );
  }

  // Chặn nới: nếu workspace KHÁC đã đóng dấu file này ở DB (D107 lớp 3 · UNIQUE
  // sheetId), báo trước khi cả API Google lên tiếng.
  const conflict = await prisma.workspace.findFirst({
    where: { sheetId, NOT: { id: workspaceId } },
    select: { id: true, name: true },
  });
  if (conflict) {
    return NextResponse.json(
      {
        ok: false,
        error: 'sheet-already-linked',
        message: `File này đang gắn với workspace "${conflict.name}" — không thể dùng cho workspace hiện tại`,
      },
      { status: 409 },
    );
  }

  const sheets = getSheetsClient('write');
  try {
    const meta = await sheets.spreadsheets.get({
      spreadsheetId: sheetId,
      fields: 'properties(title),sheets(properties(title))',
    });
    const sheetTitles = (meta.data.sheets ?? [])
      .map((s) => s.properties?.title ?? '')
      .filter(Boolean);

    const [fp, projectOsSignal, fundsHeader] = await Promise.all([
      readFingerprint(sheets, sheetId, workspaceId),
      detectProjectOsSignal(sheets, sheetId),
      checkFundsHeader(sheets, sheetId).catch((err: Error) => ({
        ok: false as const,
        error: `Funds header check failed: ${err.message}`,
        missing: [],
        found: [],
      })),
    ]);

    return NextResponse.json({
      ok: true,
      sheetId,
      title: meta.data.properties?.title ?? '',
      sheetTitles,
      fingerprint: fp,
      projectOsSignal,
      fundsHeader,
      currentSheetId: (await prisma.workspace.findUnique({
        where: { id: workspaceId },
        select: { sheetId: true },
      }))?.sheetId ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Google API PERMISSION_DENIED = Founder QUÊN share cho service account
    // (D108 · bước ② hay bị quên nhất).
    if (/PERMISSION_DENIED|permission/i.test(message)) {
      return NextResponse.json(
        {
          ok: false,
          error: 'no-permission',
          message:
            'Robot chưa có quyền đọc file này. Vào Google Sheet > Share, thêm email robot với quyền Editor rồi thử lại.',
        },
        { status: 403 },
      );
    }
    return NextResponse.json(
      { ok: false, error: 'preview-failed', message },
      { status: 500 },
    );
  }
}
