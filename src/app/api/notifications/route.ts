import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  const session = await requireSession();
  const { searchParams } = new URL(req.url);
  const onlyUnread = searchParams.get('unread') === '1';
  const items = await prisma.notification.findMany({
    where: { userId: session.sub, ...(onlyUnread ? { isRead: false } : {}) },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  const unreadCount = onlyUnread ? items.length : await prisma.notification.count({ where: { userId: session.sub, isRead: false } });
  return NextResponse.json({ ok: true, items, unreadCount });
}
