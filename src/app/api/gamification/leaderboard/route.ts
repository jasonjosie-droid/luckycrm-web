import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { leaderboard } from '@/lib/gamification';

export const runtime = 'nodejs';

export async function GET() {
  const session = await requireSession();
  const board = await leaderboard(session);
  return NextResponse.json({ ok: true, items: board });
}
