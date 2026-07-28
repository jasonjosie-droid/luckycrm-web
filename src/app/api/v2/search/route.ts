import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { searchAll, saveHistory } from '@/lib/search';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim();
  const category = searchParams.get('type') || 'all';
  const limit = Number(searchParams.get('limit')) || 40;
  const noSave = searchParams.get('save') === '0';

  const result = await searchAll(q, session, { category, limit });
  if (q && !noSave) saveHistory(session.sub, q, result.total, category).catch(() => {});
  return NextResponse.json(result);
}
