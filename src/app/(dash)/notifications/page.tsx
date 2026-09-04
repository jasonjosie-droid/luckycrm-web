import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import NotificationsClient from './NotificationsClient';

export const dynamic = 'force-dynamic';

export default async function NotificationsPage() {
  const session = await requireSession();
  const [items, user] = await Promise.all([
    prisma.notification.findMany({ where: { userId: session.sub }, orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.user.findUnique({ where: { id: session.sub }, select: { email: true, emailNotifications: true } }),
  ]);
  return (
    <div>
      <h1 className="text-2xl font-strong mb-1">Notifications</h1>
      <p className="muted text-sm mb-6">Hộp thư trong app + cấu hình email.</p>
      <NotificationsClient initial={items} email={user?.email || ''} emailNotifications={user?.emailNotifications ?? true} />
    </div>
  );
}
