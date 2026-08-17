// K7c-α · V5d · POST /api/aos-sheet/sync-funds
//
// Chạy sync `CampaignTopup` → sheet `Funds`. Gate FOUNDER+ độc lập với màn
// (D102). Đi qua `writeToSheet` — một-cửa-ghi, dấu vân tay đọc-so trước, advisory
// lock, idempotent-by-key (V3 lớp 2+4).
//
// Trả về WriteReport để UI hiển thị "đã ghi những gì" (D131b · guard `l`).

import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { resolveEffectiveWorkspaceId } from '@/lib/effective-workspace-lookup';
import { writeToSheet } from '@/lib/aos-sheet/writer';
import { fundsHandler } from '@/lib/aos-sheet/writers/funds';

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

  try {
    const report = await writeToSheet({
      workspaceId,
      target: 'Funds',
      handler: fundsHandler(),
    });
    return NextResponse.json({ ok: true, report });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: 'sync-failed', message }, { status: 500 });
  }
}
