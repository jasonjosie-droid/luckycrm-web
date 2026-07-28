import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { evaluateAllAccountsForStaleness } from '@/lib/alerts/engine';

export const runtime = 'nodejs';

export async function POST() {
  await requireSession();
  const created = await evaluateAllAccountsForStaleness();
  return NextResponse.json({ ok: true, candidates: created.length });
}
