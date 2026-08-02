import { redirect } from 'next/navigation';
import DashChrome from '@/components/shell/DashChrome';
import { requireSession } from '@/lib/auth';
import { resolveActiveWorkspace, listMemberships } from '@/lib/workspace';
import { listGrantedHrefs } from '@/lib/entitlements';
import { getViewMode } from '@/lib/view-mode';

export default async function DashLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const workspace = await resolveActiveWorkspace(session);
  if (!workspace && !session.isSystem) {
    const memberships = await listMemberships(session.sub);
    if (memberships.length === 0) redirect('/limbo');
  }
  const [grantedHrefs, viewMode] = await Promise.all([
    listGrantedHrefs(workspace?.id ?? null, !!session.isSystem),
    getViewMode(session),
  ]);
  return (
    <DashChrome
      session={{ name: session.name, role: workspace?.role ?? (session.isSystem ? 'SYSTEM' : session.role), isSystem: session.isSystem }}
      workspace={workspace ? { id: workspace.id, name: workspace.name } : null}
      grantedHrefs={grantedHrefs}
      viewMode={viewMode}
    >
      {children}
    </DashChrome>
  );
}
