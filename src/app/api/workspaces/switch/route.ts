import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, canBypassWorkspace } from '@/lib/auth';
import { writeWorkspaceCookie } from '@/lib/workspace';
import { SYSTEM_ROOT_SLUG } from '@/lib/lpp-token';
import { isWorkspaceVisible } from '@/lib/workspace-visibility.mjs';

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
  const isSystem = canBypassWorkspace(session);

  // SYSTEM can switch to any workspace even without membership.
  if (!membership) {
    if (!isSystem) return NextResponse.json({ ok: false, error: 'not-a-member' }, { status: 403 });
    const ws = await prisma.workspace.findUnique({ where: { id } });
    if (!ws) return NextResponse.json({ ok: false, error: 'workspace-not-found' }, { status: 404 });
    await writeWorkspaceCookie(id);
    return NextResponse.json({ ok: true, workspace: { id: ws.id, slug: ws.slug, name: ws.name }, systemBypass: true });
  }

  // K12 · D97 (2026-08-16): dù là member `system-root`, chế độ Founder
  // KHÔNG được switch vào — nhoè ranh giới D68. Phải elevate SYSTEM trước.
  if (!isWorkspaceVisible(membership.workspace.slug, { isSystem, hiddenSlug: SYSTEM_ROOT_SLUG })) {
    return NextResponse.json({ ok: false, error: 'workspace-not-found' }, { status: 404 });
  }

  await writeWorkspaceCookie(id);
  return NextResponse.json({ ok: true, workspace: { id: membership.workspace.id, slug: membership.workspace.slug, name: membership.workspace.name } });
}
