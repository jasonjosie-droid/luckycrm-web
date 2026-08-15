import { NextResponse } from 'next/server';
import { checkApiRole } from '@/lib/auth';
import { writeWorkspaceId } from '@/lib/ws-scope';
import { parseXlsxBuffer, previewXlsx, ingestCommissionRows } from '@/lib/commission-import';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// POST /api/commission/import
// Body: multipart/form-data with:
//   - file: XLSX file
//   - dryRun: '1' → preview only (no DB write)
//   - workspaceId?: number (optional, uses session)
export async function POST(req: Request) {
  const s = await checkApiRole('MEDIA_BUYER');
  if (s instanceof Response) return s;

  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ ok: false, error: 'expected-multipart' }, { status: 400 });

  const file = form.get('file');
  if (!(file instanceof Blob)) {
    return NextResponse.json({ ok: false, error: 'no-file' }, { status: 400 });
  }
  if (file.size > 20 * 1024 * 1024) {
    return NextResponse.json({ ok: false, error: 'file-too-large-max-20MB' }, { status: 400 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const dryRun = form.get('dryRun') === '1';
  // P-B.3b: workspace is server-derived from the session (never client-supplied), so a
  // buyer cannot import commission into another tenant's workspace.
  const workspaceId = await writeWorkspaceId(s);

  if (dryRun) {
    const preview = previewXlsx(buf);
    return NextResponse.json({
      ok: true,
      dryRun: true,
      rowCount: preview.rows.length,
      errorCount: preview.errors.length,
      errors: preview.errors.slice(0, 20),
      preview: preview.rows.slice(0, 10),
      summary: preview.summary,
    });
  }

  const { rows, errors } = parseXlsxBuffer(buf);
  if (rows.length === 0) {
    return NextResponse.json({
      ok: false,
      error: 'no-valid-rows',
      errors: errors.slice(0, 20),
    }, { status: 400 });
  }

  try {
    const result = await ingestCommissionRows(rows, {
      workspaceId,
      importSource: 'XLSX',
    });
    return NextResponse.json({
      ok: true,
      totalRows: rows.length,
      imported: result.imported,
      skipped: result.skipped,
      offersCreated: result.offersCreated,
      // K3b V2 · D-gate: mã đơn vị không có trong Currency (SoT · D89) — đếm để UI hiện.
      unresolvedCurrencies: result.unresolvedCurrencies,
      errorCount: errors.length,
      errors: errors.slice(0, 20),
    });
  } catch (err) {
    return NextResponse.json({
      ok: false,
      error: String((err as Error).message),
    }, { status: 500 });
  }
}
