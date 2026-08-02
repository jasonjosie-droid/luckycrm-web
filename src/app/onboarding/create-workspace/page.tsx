import { redirect } from 'next/navigation';
import { requireSession } from '@/lib/auth';
import { listMemberships } from '@/lib/workspace';
import CreateWorkspaceClient from './CreateWorkspaceClient';

export const dynamic = 'force-dynamic';

export default async function CreateWorkspaceOnboardingPage() {
  const session = await requireSession();
  const memberships = await listMemberships(session.sub);
  if (memberships.length > 0 && !session.isMastermind) redirect('/dashboard');
  return <CreateWorkspaceClient userName={session.name} />;
}
