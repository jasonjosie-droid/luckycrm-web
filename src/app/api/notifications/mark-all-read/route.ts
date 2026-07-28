import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST() {
  const session = await requireSession();
  const result = await prisma.notification.updateMany({ where: { userId: session.sub, isRead: false }, data: { isRead: true } });
  return NextResponse.json({ ok: true, count: result.count });
}
