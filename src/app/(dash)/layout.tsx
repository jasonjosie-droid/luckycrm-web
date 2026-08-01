import DashChrome from '@/components/shell/DashChrome';
import { requireSession } from '@/lib/auth';
import { resolveActiveWorkspace } from '@/lib/workspace';

export default async function DashLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const workspace = await resolveActiveWorkspace(session);
  return (
    <DashChrome
      session={{ name: session.name, role: session.role }}
      workspace={workspace ? { id: workspace.id, name: workspace.name } : null}
    >
      {children}
    </DashChrome>
  );
}
