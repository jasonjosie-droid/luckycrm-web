import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import CreateWorkspaceClient from './CreateWorkspaceClient';

export const dynamic = 'force-dynamic';

export default async function CreateWorkspaceOnboardingPage() {
  const session = await requireSession();
  if (!session.isMastermind) {
    const founderMembership = await prisma.membership.findFirst({
      where: { userId: session.sub, role: { in: ['FOUNDER', 'OWNER'] } },
      select: { id: true },
    });
    if (!founderMembership) redirect('/limbo');
  }
  return <CreateWorkspaceClient userName={session.name} />;
}
