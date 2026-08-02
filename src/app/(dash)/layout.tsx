import { redirect } from 'next/navigation';
import DashChrome from '@/components/shell/DashChrome';
import { requireSession } from '@/lib/auth';
import { resolveActiveWorkspace, listMemberships } from '@/lib/workspace';

export default async function DashLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const workspace = await resolveActiveWorkspace(session);
  if (!workspace && !session.isMastermind) {
    const memberships = await listMemberships(session.sub);
    if (memberships.length === 0) redirect('/limbo');
  }
  return (
    <DashChrome
      session={{ name: session.name, role: workspace?.role ?? (session.isMastermind ? 'MASTERMIND' : session.role), isMastermind: session.isMastermind }}
      workspace={workspace ? { id: workspace.id, name: workspace.name } : null}
    >
      {children}
    </DashChrome>
  );
}
