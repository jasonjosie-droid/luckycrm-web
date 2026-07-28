import { requireSession } from '@/lib/auth';
import { listMemberships, resolveActiveWorkspace } from '@/lib/workspace';
import WorkspacesClient from './WorkspacesClient';

export const dynamic = 'force-dynamic';

export default async function WorkspacesPage() {
  const session = await requireSession();
  const [memberships, active] = await Promise.all([
    listMemberships(session.sub),
    resolveActiveWorkspace(session),
  ]);
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Workspaces</h1>
      <p className="muted text-sm mb-4">
        Mỗi workspace là 1 tenant riêng biệt — accounts / projects / employees scoped độc lập.
        Bạn có thể là <strong>member</strong> nhiều workspace với role khác nhau (OWNER / ADMIN / MANAGER / MEMBER / VIEWER).
      </p>
      <WorkspacesClient
        activeId={active?.id || null}
        memberships={memberships}
        canCreate={session.role === 'OWNER'}
        currentUserId={session.sub}
      />
    </div>
  );
}
