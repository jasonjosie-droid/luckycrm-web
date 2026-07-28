import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { getHistory } from '@/lib/search';

export const runtime = 'nodejs';

export async function GET() {
  const session = await requireSession();
  const items = await getHistory(session.sub, 10);
  return NextResponse.json({ ok: true, items });
}

export async function DELETE() {
  const session = await requireSession();
  await prisma.searchHistory.deleteMany({ where: { userId: session.sub } });
  return NextResponse.json({ ok: true });
}
