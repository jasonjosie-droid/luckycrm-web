import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { buildSnapshot, renderEmailHtml, renderTelegramText, type ReportKind } from '@/lib/reports';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  await requireSession();
  const { searchParams } = new URL(req.url);
  const kind = (searchParams.get('kind') || 'DAILY_SUMMARY') as ReportKind;
  const name = searchParams.get('name') || 'Preview';
  if (!['DAILY_SUMMARY', 'WEEKLY_SUMMARY', 'MONTHLY_SUMMARY'].includes(kind)) return NextResponse.json({ ok: false, error: 'bad-kind' }, { status: 400 });
  const snapshot = await buildSnapshot(kind);
  if (searchParams.get('format') === 'html') {
    return new Response(renderEmailHtml(snapshot, name), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
  return NextResponse.json({ ok: true, snapshot, telegram: renderTelegramText(snapshot, name) });
}
