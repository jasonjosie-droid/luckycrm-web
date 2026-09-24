import { cache } from 'react';
import { cookies } from 'next/headers';
import { prisma } from './db';
import { endElevationOnWorkspaceChange, type Session } from './auth';
import { SYSTEM_ROOT_SLUG } from './lpp-token';
import { filterVisibleWorkspaces } from './workspace-visibility.mjs';

const WORKSPACE_COOKIE = 'lucky_workspace';

export type WorkspaceContext = { id: number; name: string; slug: string; role: string };

export async function readWorkspaceCookie(): Promise<number | null> {
  const c = await cookies();
  const raw = c.get(WORKSPACE_COOKIE)?.value;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function writeWorkspaceCookie(id: number) {
  const c = await cookies();
  c.set(WORKSPACE_COOKIE, String(id), { httpOnly: false, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
  // D476 (HF-1): a workspace change ends elevation stamped to another workspace.
  await endElevationOnWorkspaceChange(id);
}

export async function clearWorkspaceCookie() {
  const c = await cookies();
  c.delete(WORKSPACE_COOKIE);
}

export async function listMemberships(userId: number): Promise<Array<{ workspace: { id: number; slug: string; name: string }; role: string; isDefault: boolean }>> {
  // Guard: Prisma Client có thể chưa regenerate với Membership model
  const membershipClient = (prisma as { membership?: { findMany: (args: unknown) => Promise<unknown> } }).membership;
  if (!membershipClient) return [];
  try {
    return await prisma.membership.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
      select: {
        role: true, isDefault: true,
        workspace: { select: { id: true, slug: true, name: true } },
      },
    });
  } catch {
    return [];
  }
}

// PERF-01α · V1 · React cache() dedupe cùng session trong 1 request. Layout +
// RSC page cùng gọi ⇒ 1 lần listMemberships + tối đa 1 workspace.findUnique.
export const resolveActiveWorkspace = cache(
  async (session: Session): Promise<WorkspaceContext | null> => {
    const raw = await listMemberships(session.sub);
    // K12 · D97 (2026-08-16): chế độ Founder KHÔNG được kẹt trong `system-root`.
    // Lọc TRƯỚC khi match/preferred ⇒ khi user tụt SYSTEM, membership của
    // system-root biến khỏi bảng chọn ⇒ fallback về workspace thật đầu tiên.
    // Không có ⇒ null ⇒ layout đá về /limbo. Không tạo vòng lặp vì limbo cũng
    // dùng cùng hàm này (chống ping-pong · [[project_workspace_redirect_loop_shipped]]).
    const memberships = filterVisibleWorkspaces(
      raw,
      (m) => m.workspace.slug,
      { isElevated: !!session.isElevated, hiddenSlug: SYSTEM_ROOT_SLUG },
    );
    const cookieId = await readWorkspaceCookie();

    if (cookieId) {
      const match = memberships.find((m) => m.workspace.id === cookieId);
      if (match) return { id: match.workspace.id, name: match.workspace.name, slug: match.workspace.slug, role: match.role };
      // D464 (Block 2a · cross-tenant removal): removed the SYSTEM cookie-bypass
      // that resolved an elevated session into ANY workspace (synthetic 'SYSTEM'
      // role) without a membership — that was cross-tenant sight. Elevated now
      // falls through to its own validated membership below, like everyone else.
      // (Role-tier semantics keep flowing through wsRole:'SYSTEM' in
      // effective-workspace-lookup — Block 2b.)
    }
    if (memberships.length === 0) return null;
    const preferred = memberships.find((m) => m.isDefault) || memberships[0];
    return { id: preferred.workspace.id, name: preferred.workspace.name, slug: preferred.workspace.slug, role: preferred.role };
  },
);

export function workspaceScope(ws: WorkspaceContext | null): { workspaceId?: number } {
  if (!ws) return {};
  return { workspaceId: ws.id };
}
