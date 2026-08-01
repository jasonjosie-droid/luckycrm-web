// GET /api/currency-rate?source=USD&target=VND — Wise live rate, cache 10min.

import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { fetchWiseRate } from '@/lib/util/wise-currency';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const url = new URL(req.url);
  const source = url.searchParams.get('source') || '';
  const target = url.searchParams.get('target') || '';
  if (!source || !target) return NextResponse.json({ ok: false, error: 'missing source/target' }, { status: 400 });
  const result = await fetchWiseRate(source, target);
  if ('error' in result) return NextResponse.json({ ok: false, ...result }, { status: 502 });
  return NextResponse.json({ ok: true, source, target, ...result });
}
