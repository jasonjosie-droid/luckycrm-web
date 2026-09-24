import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession } from '@/lib/auth';
import { generateLppToken, hashLppToken } from '@/lib/lpp-token';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const workspaceId = Number(id);

  // Any member of workspace can see their own tokens for that workspace.
  const membership = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: session.sub, workspaceId } } });
  // D465 (HF-2 · uniform with checkApiRoleForWorkspace): non-member → 404.
  if (!membership) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  const items = await prisma.lppToken.findMany({
    where: { userId: session.sub, workspaceId },
    orderBy: { createdAt: 'desc' },
    select: { id: true, tokenPrefix: true, label: true, lastUsedAt: true, ipLastSeen: true, usageCount: true, revokedAt: true, createdAt: true },
  });
  return NextResponse.json({ ok: true, items });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireSession();
  const { id } = await params;
  const workspaceId = Number(id);

  const membership = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: session.sub, workspaceId } } });
  // D465 (HF-2 · uniform with checkApiRoleForWorkspace): non-member → 404.
  if (!membership) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const label = body?.label ? String(body.label).slice(0, 60) : null;

  const { token, prefix } = generateLppToken();
  const tokenHash = hashLppToken(token);

  const created = await prisma.lppToken.create({
    data: { userId: session.sub, workspaceId, tokenHash, tokenPrefix: prefix, label },
    select: { id: true, tokenPrefix: true, label: true, createdAt: true },
  });
  await audit(session, { action: 'LPP_TOKEN.CREATE', target: 'workspace', targetId: workspaceId, meta: { tokenId: created.id, prefix }, ip: ipFromRequest(req) });

  // Plaintext token returned ONCE. Server never stores plaintext.
  return NextResponse.json({ ok: true, token, tokenId: created.id, prefix, createdAt: created.createdAt }, { status: 201 });
}
