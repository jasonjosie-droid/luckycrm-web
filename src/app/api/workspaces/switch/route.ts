import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, canBypassWorkspace } from '@/lib/auth';
import { writeWorkspaceCookie } from '@/lib/workspace';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  const session = await requireSession();
  const { workspaceId } = await req.json().catch(() => ({}));
  const id = Number(workspaceId);
  if (!id) return NextResponse.json({ ok: false, error: 'workspaceId-required' }, { status: 400 });

  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId: session.sub, workspaceId: id } },
    include: { workspace: true },
  });

  // MASTERMIND can switch to any workspace even without membership.
  if (!membership) {
    if (!canBypassWorkspace(session)) return NextResponse.json({ ok: false, error: 'not-a-member' }, { status: 403 });
    const ws = await prisma.workspace.findUnique({ where: { id } });
    if (!ws) return NextResponse.json({ ok: false, error: 'workspace-not-found' }, { status: 404 });
    await writeWorkspaceCookie(id);
    return NextResponse.json({ ok: true, workspace: { id: ws.id, slug: ws.slug, name: ws.name }, mastermindBypass: true });
  }

  await writeWorkspaceCookie(id);
  return NextResponse.json({ ok: true, workspace: { id: membership.workspace.id, slug: membership.workspace.slug, name: membership.workspace.name } });
}
