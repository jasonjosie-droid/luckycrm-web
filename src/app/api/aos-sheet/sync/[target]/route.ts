// K7c-γ · V1 · POST /api/aos-sheet/sync/[target]
//
// MỘT CỬA SYNC — đọc bảng khai `SYNC_TARGETS` (src/lib/aos-sheet/sync-targets.ts).
// Thay 4 route sao chép ("sync-funds/route.ts" của α) bằng 1 route dynamic
// đọc từ bảng (luật 6 · RULE-3 · D133b · §0.1e luật 2).
//
// - Gate FOUNDER+ ở MÁY CHỦ, khai 1 chỗ (khuôn `sync-funds/route.ts:18` của α).
// - Khoá `target` LẠ ⇒ **404** (không phải 500 — 404 nói rõ "route không có
//   khoá đó", 500 nói "internal error, cần logs" · sai chẩn đoán).
// - Kết quả trả về giữ nguyên `WriteReport` — D131b: mục đích γ là ĐỐI CHIẾU,
//   phải báo lại "đã ghi những gì".

import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { writeToSheet } from '@/lib/aos-sheet/writer';
import { SYNC_TARGETS, type SyncTargetKey } from '@/lib/aos-sheet/sync-targets';

export const runtime = 'nodejs';

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ target: string }> },
) {
  const gate = await checkApiRole('FOUNDER');
  if (gate instanceof Response) return gate;
  const session = gate;

  const { target } = await params;
  const handlerFactory = SYNC_TARGETS[target as SyncTargetKey];
  if (!handlerFactory) {
    return NextResponse.json(
      {
        ok: false,
        error: 'unknown-target',
        message: `Sync target "${target}" không có trong SYNC_TARGETS — kiểm src/lib/aos-sheet/sync-targets.ts`,
        target,
      },
      { status: 404 },
    );
  }

  const eff = await resolveEffectiveWorkspaceId(session);
  const workspaceId = eff.wsId;
  if (!workspaceId) {
    return NextResponse.json({ ok: false, error: 'no-active-workspace' }, { status: 400 });
  }

  try {
    const report = await writeToSheet({
      workspaceId,
      target,
      handler: handlerFactory(),
    });
    return NextResponse.json({ ok: true, report });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: 'sync-failed', message }, { status: 500 });
  }
}
