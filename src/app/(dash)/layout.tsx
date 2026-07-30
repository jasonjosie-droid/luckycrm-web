import Sidebar from '@/components/Sidebar';
import NotificationBell from '@/components/NotificationBell';
import LiveIndicator from '@/components/LiveIndicator';
import CommandPalette from '@/components/CommandPalette';
import WorkspaceSwitcher from '@/components/WorkspaceSwitcher';
import ThemeToggle from '@/components/ThemeToggle';
import { requireSession } from '@/lib/auth';
import { resolveActiveWorkspace } from '@/lib/workspace';

export default async function DashLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const workspace = await resolveActiveWorkspace(session);
  return (
    <div className="flex min-h-screen">
      <Sidebar name={session.name} role={session.role} />
      <main className="flex-1 lp-main" style={{ background: 'var(--surface)', minWidth: 0 }}>
        <div
          className="flex items-center justify-end gap-2 md:gap-3 px-4 md:px-8 py-3"
          style={{ background: 'var(--bg)', borderBottom: '1px solid var(--border)', paddingLeft: 'max(56px, 1rem)' }}
        >
          <WorkspaceSwitcher activeId={workspace?.id || null} activeName={workspace?.name || null} />
          <CommandPalette />
          <ThemeToggle />
          <LiveIndicator />
          <NotificationBell />
        </div>
        <div className="p-4 md:p-6 lg:px-8 mx-auto w-full" style={{ maxWidth: 'min(100%, 1800px)' }}>{children}</div>
      </main>
    </div>
  );
}
