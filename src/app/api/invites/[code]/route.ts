import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getSession, hasAtLeast } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

// Public read — used by /invite/[code] landing page to preview invite context.
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const invite = await prisma.invite.findUnique({
    where: { code },
    include: {
      workspace: { select: { id: true, name: true, slug: true } },
      invitedBy: { select: { id: true, name: true, email: true } },
    },
  });
  if (!invite) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
  if (invite.revokedAt) return NextResponse.json({ ok: false, error: 'revoked' }, { status: 410 });
  if (invite.expiresAt < new Date()) return NextResponse.json({ ok: false, error: 'expired' }, { status: 410 });
  if (invite.usedCount >= invite.maxUses) return NextResponse.json({ ok: false, error: 'exhausted' }, { status: 410 });
  return NextResponse.json({
    ok: true,
    invite: {
      code: invite.code,
      invitedRole: invite.invitedRole,
      expiresAt: invite.expiresAt,
      remainingUses: invite.maxUses - invite.usedCount,
      workspace: invite.workspace, // K13 · null nếu chế độ 2 (V4)
      email: invite.email,          // K13 · V9: null = chế độ mã chuyển tay
      invitedBy: invite.invitedBy,
    },
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const { code } = await params;
  const invite = await prisma.invite.findUnique({ where: { code } });
  if (!invite) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  if (!session.isSystem) {
    // K13 · V4 (D121c): invite chế độ 2 (workspaceId = null) ⇒ chỉ người tạo hoặc SYSTEM revoke được.
    // CẤM bịa workspaceId (⑤ · MASTER câu 1).
    if (invite.workspaceId == null) {
      if (invite.invitedById !== session.sub) {
        return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
      }
    } else {
      const m = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: session.sub, workspaceId: invite.workspaceId } } });
      const canManage = !!m && hasAtLeast(m.role, 'LEADER');
      if (!canManage) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
    }
  }

  await prisma.invite.update({ where: { code }, data: { revokedAt: new Date() } });
  await audit(session, {
    action: 'INVITE.REVOKE',
    target: 'workspace',
    targetId: invite.workspaceId, // K13: null = mời không gắn nhóm, cấm bịa 0/-1.
    meta: { code, hadWorkspace: invite.workspaceId != null },
    ip: ipFromRequest(req),
  });
  return NextResponse.json({ ok: true });
}
