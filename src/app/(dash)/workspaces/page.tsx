import { requireSession } from '@/lib/auth';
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

  // isElevated here drives only UI/capability (elevated badge · create gate) — 2b.
  const isElevated = session.isElevated === true;
  // K12 · D97 (2026-08-16): giấu `system-root` khỏi Founder ở SERVER.
  const memberships = filterVisibleWorkspaces(
    raw,
    (m) => m.workspace.slug,
    { isElevated, hiddenSlug: SYSTEM_ROOT_SLUG },
  );
  // D464 (Block 2a · cross-tenant removal): removed the SYSTEM all-workspaces
  // admin list — an elevated session no longer sees every tenant's workspace.
  // It manages only workspaces it holds a membership in (via `memberships`).
  const allWorkspaces: { id: number; slug: string; name: string; status: string; createdAt: Date; _count: { memberships: number } }[] = [];

  // Only FOUNDER (any ws) or elevated can create new workspaces (own-scoped
  // capability = Block 2b; D464 is about SIGHT, not workspace-create capability).
  const founderMembership = isElevated
    ? true
    : Boolean(await prisma.membership.findFirst({
        where: { userId: session.sub, role: 'FOUNDER' },
        select: { id: true },
      }));

  return (
    <div>
      <h1 className="text-2xl font-strong mb-1">Workspaces</h1>
      <p className="muted text-sm mb-4 max-w-prose">
        Mỗi workspace giữ dữ liệu độc lập. Bạn có thể tham gia nhiều workspace với vai trò khác nhau.
      </p>
      <WorkspacesClient
        activeId={active?.id || null}
        memberships={memberships}
        allWorkspaces={allWorkspaces.map((w) => ({ ...w, createdAt: w.createdAt.toISOString(), memberCount: w._count.memberships }))}
        isElevated={isElevated}
        canCreate={founderMembership}
        currentUserId={session.sub}
      />
    </div>
  );
}
