import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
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
  // D464 (Block 2a · cross-tenant removal): removed the SYSTEM "switch into any
  // workspace without membership" bypass — that was cross-tenant ENTRY. Every
  // session (incl. elevated) may switch only into a workspace it has a membership in.
  // Block 5 (D469): the hidden system-root workspace is deleted, so there is no
  // longer a hidden slug to reject here — membership is the only gate.
  if (!membership) {
    return NextResponse.json({ ok: false, error: 'not-a-member' }, { status: 403 });
  }

  await writeWorkspaceCookie(id);
  return NextResponse.json({ ok: true, workspace: { id: membership.workspace.id, slug: membership.workspace.slug, name: membership.workspace.name } });
}
