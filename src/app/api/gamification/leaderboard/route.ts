import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { leaderboard } from '@/lib/gamification';

export const runtime = 'nodejs';

export async function GET() {
  await requireSession();
  const board = await leaderboard();
  return NextResponse.json({ ok: true, items: board });
}
