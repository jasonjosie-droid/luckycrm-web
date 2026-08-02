import { cookies } from 'next/headers';
import { prisma } from './db';
import type { Session } from './auth';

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

export async function resolveActiveWorkspace(session: Session): Promise<WorkspaceContext | null> {
  const memberships = await listMemberships(session.sub);
  const cookieId = await readWorkspaceCookie();

  if (cookieId) {
    const match = memberships.find((m) => m.workspace.id === cookieId);
    if (match) return { id: match.workspace.id, name: match.workspace.name, slug: match.workspace.slug, role: match.role };
    // MASTERMIND bypass: cookie points to workspace user is not member of — allow with synthetic MASTERMIND role.
    if (session.isMastermind) {
      const ws = await prisma.workspace.findUnique({ where: { id: cookieId } });
      if (ws) return { id: ws.id, name: ws.name, slug: ws.slug, role: 'MASTERMIND' };
    }
  }
  if (memberships.length === 0) return null;
  const preferred = memberships.find((m) => m.isDefault) || memberships[0];
  return { id: preferred.workspace.id, name: preferred.workspace.name, slug: preferred.workspace.slug, role: preferred.role };
}

export function workspaceScope(ws: WorkspaceContext | null): { workspaceId?: number } {
  if (!ws) return {};
  return { workspaceId: ws.id };
}
