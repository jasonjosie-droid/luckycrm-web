import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getSession, hasAtLeast } from '@/lib/auth';
import { audit, ipFromRequest } from '@/lib/audit';

export const runtime = 'nodejs';

// Public read — used by /invite/[code] landing page to preview invite context.
// D124 (17/08): cửa VÔ DANH ⇒ chỉ trả thứ người nhận BUỘC PHẢI BIẾT để hành động.
// Cắt ở đây (không phải ẩn ở UI): email + id người mời KHÔNG rời DB · số lượt còn
// lại KHÔNG lộ chi tiết cơ chế cho khách vô danh. Chạm D46 (Mastermind hidden).
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const invite = await prisma.invite.findUnique({
    where: { code },
    include: {
      workspace: { select: { id: true, name: true, slug: true } },
      invitedBy: { select: { name: true } }, // D124c · CẤM thêm email/id — vá giả nếu chỉ ẩn ở UI.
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
      workspace: invite.workspace, // K13 · null nếu chế độ 2 (V4)
      email: invite.email,          // K13 · V9: null = chế độ mã chuyển tay (email CỦA CHÍNH người nhận — không phải của người mời)
      invitedBy: invite.invitedBy,  // D124c · CHỈ { name } — không id, không email.
    },
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  const { code } = await params;
  const invite = await prisma.invite.findUnique({ where: { code } });
  if (!invite) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });

  // D464/D470 (HF-1): the same rule for EVERY session — elevated included.
  // K13 · V4 (D121c): invite chế độ 2 (workspaceId = null) ⇒ chỉ người tạo revoke được.
  // CẤM bịa workspaceId (⑤ · MASTER câu 1).
  if (invite.workspaceId == null) {
    if (invite.invitedById !== session.sub) {
      return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
    }
  } else {
    const m = await prisma.membership.findUnique({ where: { userId_workspaceId: { userId: session.sub, workspaceId: invite.workspaceId } } });
    // D465 (HF-2): a non-member of the invite's workspace gets 404 — never confirm a
    // foreign invite exists. A member below LEADER gets an honest 403.
    if (!m) return NextResponse.json({ ok: false, error: 'not-found' }, { status: 404 });
    if (!hasAtLeast(m.role, 'LEADER')) return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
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
