import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { audit, ipFromRequest } from '@/lib/audit';
import { extractSheetId, previewSheet, syncSheet } from '@/lib/sheets-sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// POST /api/commission/sheets/sync
// body: { sheetIdOrUrl: string, range?: 'A:G', dryRun?: boolean, workspaceId?: number }
export async function POST(req: Request) {
  const s = await checkApiRole('MANAGER');
  if (s instanceof Response) return s;

  const body = await req.json().catch(() => ({}));
  const sheetIdOrUrl = String(body?.sheetIdOrUrl || '').trim();
  const range = body?.range ? String(body.range) : undefined;
  const dryRun = !!body?.dryRun;
  // P-B.3b/4: workspace is server-derived from the session — never client-supplied,
  // so a manager cannot sync commission into another tenant's workspace.
  const workspaceId = await writeWorkspaceId(s);

  const sheetId = extractSheetId(sheetIdOrUrl);
  if (!sheetId) {
    return NextResponse.json({ ok: false, error: 'invalid-sheet-id-or-url' }, { status: 400 });
  }

  try {
    if (dryRun) {
      const preview = await previewSheet(sheetId, range);
      return NextResponse.json({ ok: true, dryRun: true, sheetId, ...preview });
    }
    const result = await syncSheet({ sheetId, range, workspaceId });
    await audit(s, {
      action: 'COMMISSION.SHEETS.SYNC',
      target: 'sheet',
      targetId: sheetId,
      meta: { range, imported: result.imported, skipped: result.skipped, offersCreated: result.offersCreated.length },
      ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, sheetId, ...result });
  } catch (err) {
    const msg = String((err as Error).message || err);
    const status = msg === 'no-sheets-auth' ? 400 : 500;
    return NextResponse.json({ ok: false, error: msg }, { status });
  }
}
