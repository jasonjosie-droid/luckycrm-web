// K7c-α · V4c · D131c · D107 lớp 1 · POST /api/aos-sheet/preview
// K7c-γ · V3 · D129c — KIỂM ĐỦ 4 HỢP ĐỒNG, không chỉ 1
//
// Dán link ⇒ LKCRM ĐỌC TRƯỚC và HIỆN RA cái nó thấy:
//   - Danh sách tên sheet
//   - Đã có dấu vân tay của workspace này chưa · dấu vân tay của workspace khác
//   - Có dấu hiệu ProjectOS đang dùng file này không (cảnh báo mạnh)
//   - 🟥 γ: kiểm header cho CẢ 4 hợp đồng (Funds · Project · CommissionA ·
//     AdsCost) — trước γ chỉ kiểm Funds ⇒ ba writer kia ghi vào sheet chưa
//     ai kiểm hình dạng, đúng cảnh D129c dựng ra để chặn ("ghi lương vào
//     cột mật khẩu mà không ai biết").
//
// 🟥 Route này KHÔNG đóng dấu, KHÔNG lưu sheetId, KHÔNG bật ghi.
// Bật ghi chỉ xảy ra khi Founder gọi `/api/aos-sheet/confirm` với xác nhận
// tường minh (D131c · luật V4c). Guard `(c)` mở rộng.

import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { extractSheetId, getSheetsClient } from '@/lib/aos-sheet/auth';
import { readFingerprint, detectProjectOsSignal } from '@/lib/aos-sheet/fingerprint';
import { checkSheetHeader, SHEET_CONTRACTS } from '@/lib/aos-sheet/preflight';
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

    // 🟥 γ · V3 · D129c — kiểm HEADER cho MỌI entry trong SHEET_CONTRACTS.
    // Đọc bảng đó thay vì hardcode 4 hợp đồng ⇒ thêm sheet thứ 5 = thêm 1
    // dòng vào SHEET_CONTRACTS, route này TỰ chấm (§0.1e luật 2).
    // Sheet nào lệch ⇒ chặn ghi ĐÚNG sheet đó (không chặn cả 4 · E14).
    const headerChecksEntries = Object.entries(SHEET_CONTRACTS);
    const headerChecks = await Promise.all(
      headerChecksEntries.map(async ([key, contract]) => {
        try {
          const res = await checkSheetHeader(sheets, sheetId, contract);
          if (res.ok) {
            return {
              key,
              sheet: contract.sheet,
              ok: true as const,
              headerRow: res.headerRow,
            };
          }
          return {
            key,
            sheet: contract.sheet,
            ok: false as const,
            missing: res.missing,
            found: res.found,
            error: res.error,
          };
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          return {
            key,
            sheet: contract.sheet,
            ok: false as const,
            missing: [] as string[],
            found: [] as string[],
            error: `Header check failed: ${message}`,
          };
        }
      }),
    );

    const [fp, projectOsSignal, currentWs] = await Promise.all([
      readFingerprint(sheets, sheetId, workspaceId),
      detectProjectOsSignal(sheets, sheetId),
      prisma.workspace.findUnique({
        where: { id: workspaceId },
        select: { sheetId: true },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      sheetId,
      title: meta.data.properties?.title ?? '',
      sheetTitles,
      fingerprint: fp,
      projectOsSignal,
      // 🟥 γ V3: MẢNG kết quả per sheet — client render từng dòng,
      // chặn nút của sheet lỗi (không chặn cả 4).
      headerChecks,
      currentSheetId: currentWs?.sheetId ?? null,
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
