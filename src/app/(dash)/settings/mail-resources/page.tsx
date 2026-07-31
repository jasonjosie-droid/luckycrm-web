import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { redirect } from 'next/navigation';
import { buildMailResourceWhere } from '@/lib/mail-resource-acl';
import MailResourcesWorkspace from './MailResourcesWorkspace';

export const dynamic = 'force-dynamic';

export default async function MailResourcesPage() {
  const session = await requireSession();
  // MASTERMIND + OWNER được vào page. Khác redirect về /settings.
  if (session.role !== 'MASTERMIND' && session.role !== 'OWNER') redirect('/settings');

  const where = await buildMailResourceWhere(session);
  const [items, users, departments] = await Promise.all([
    prisma.mailResource.findMany({
      where,
      orderBy: { id: 'desc' },
      include: {
        assignments: {
          include: {
            user: { select: { id: true, name: true, email: true, role: true } },
            department: { select: { id: true, name: true, code: true } },
          },
        },
      },
      take: 5000,
    }),
    prisma.user.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: 'asc' },
    }),
    prisma.department.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, name: true, code: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  const canWrite = session.role === 'MASTERMIND' || session.role === 'OWNER';

  return (
    <MailResourcesWorkspace
      initialItems={JSON.parse(JSON.stringify(items))}
      users={users}
      departments={departments}
      sessionRole={session.role}
      canWrite={canWrite}
    />
  );
}
