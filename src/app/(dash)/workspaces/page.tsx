import { requireSession, canBypassWorkspace } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { listMemberships, resolveActiveWorkspace } from '@/lib/workspace';
import { SYSTEM_ROOT_SLUG } from '@/lib/lpp-token';
import { filterVisibleWorkspaces } from '@/lib/workspace-visibility.mjs';
import WorkspacesClient from './WorkspacesClient';

export const dynamic = 'force-dynamic';

export default async function WorkspacesPage() {
  const session = await requireSession();
  const [raw, active] = await Promise.all([
    listMemberships(session.sub),
    resolveActiveWorkspace(session),
  ]);

  const isSystem = canBypassWorkspace(session);
  // K12 · D97 (2026-08-16): giấu `system-root` khỏi Founder ở SERVER.
  const memberships = filterVisibleWorkspaces(
    raw,
    (m) => m.workspace.slug,
    { isSystem, hiddenSlug: SYSTEM_ROOT_SLUG },
  );
  const allWorkspaces = isSystem
    ? await prisma.workspace.findMany({
        orderBy: { createdAt: 'asc' },
        select: {
          id: true, slug: true, name: true, status: true, createdAt: true,
          _count: { select: { memberships: true } },
        },
      })
    : [];

  // Only FOUNDER (any ws) or SYSTEM can create new workspaces.
  const founderMembership = isSystem
    ? true
    : Boolean(await prisma.membership.findFirst({
        where: { userId: session.sub, role: 'FOUNDER' },
        select: { id: true },
      }));

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Workspaces</h1>
      <p className="muted text-sm mb-4">
        Mỗi workspace là 1 tenant riêng biệt — accounts / projects / employees scoped độc lập.
        Bạn có thể là <strong>member</strong> nhiều workspace với role khác nhau (FOUNDER / LEADER / STAFF).
      </p>
      <WorkspacesClient
        activeId={active?.id || null}
        memberships={memberships}
        allWorkspaces={allWorkspaces.map((w) => ({ ...w, createdAt: w.createdAt.toISOString(), memberCount: w._count.memberships }))}
        isSystem={isSystem}
        canCreate={founderMembership}
        currentUserId={session.sub}
      />
    </div>
  );
}
