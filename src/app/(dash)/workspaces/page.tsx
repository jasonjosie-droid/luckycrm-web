import { requireSession, canBypassWorkspace } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { listMemberships, resolveActiveWorkspace } from '@/lib/workspace';
import WorkspacesClient from './WorkspacesClient';

export const dynamic = 'force-dynamic';

export default async function WorkspacesPage() {
  const session = await requireSession();
  const [memberships, active] = await Promise.all([
    listMemberships(session.sub),
    resolveActiveWorkspace(session),
  ]);

  const isMastermind = canBypassWorkspace(session);
  const allWorkspaces = isMastermind
    ? await prisma.workspace.findMany({
        orderBy: { createdAt: 'asc' },
        select: {
          id: true, slug: true, name: true, status: true, createdAt: true,
          _count: { select: { memberships: true } },
        },
      })
    : [];

  // Only FOUNDER (any ws) or MASTERMIND can create new workspaces.
  const founderMembership = isMastermind
    ? true
    : Boolean(await prisma.membership.findFirst({
        where: { userId: session.sub, role: { in: ['FOUNDER', 'OWNER'] } },
        select: { id: true },
      }));

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Workspaces</h1>
      <p className="muted text-sm mb-4">
        Mỗi workspace là 1 tenant riêng biệt — accounts / projects / employees scoped độc lập.
        Bạn có thể là <strong>member</strong> nhiều workspace với role khác nhau (FOUNDER / LEADER / MEMBER).
      </p>
      <WorkspacesClient
        activeId={active?.id || null}
        memberships={memberships}
        allWorkspaces={allWorkspaces.map((w) => ({ ...w, createdAt: w.createdAt.toISOString(), memberCount: w._count.memberships }))}
        isMastermind={isMastermind}
        canCreate={founderMembership}
        currentUserId={session.sub}
      />
    </div>
  );
}
