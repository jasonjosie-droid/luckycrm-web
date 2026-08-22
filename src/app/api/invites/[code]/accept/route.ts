import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { writeWorkspaceCookie } from '@/lib/workspace';
import { audit, ipFromRequest } from '@/lib/audit';
import { consumeInviteAtomic, inviteErrorHttpStatus } from '@/lib/invite-guard';
// §HF-GRANT-MODEL · V4 · điểm 1 · seed hàng Permission (grantedBy=null) khi
// tạo membership. Dùng CÙNG `tx` với `tx.membership.create` — nguyên tử.
import { seedPermissionsForMembership } from '@/lib/permissions/seed-writer';

export const runtime = 'nodejs';

// K13 · V9 (D122c) — cửa nhận lời mời cho phiên ĐÃ đăng nhập.
// Cửa V9 mới (accept-with-password) xử phiên CHƯA đăng nhập + invite có email.
// 5 chỗ đọc invite.workspaceId (⑤ · MASTER câu 1): CẤM bịa giá trị khi workspaceId null,
// vế tạo Membership + cookie chỉ chạy khi có workspace; nhật ký giữ đúng sự thật.
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: 'unauthorized', hint: 'Đăng nhập rồi thử lại.' }, { status: 401 });
  const { code } = await params;

  const user = await prisma.user.findUnique({ where: { id: session.sub }, select: { emailVerified: true, status: true, email: true } });
  if (!user || user.status !== 'ACTIVE') return NextResponse.json({ ok: false, error: 'inactive' }, { status: 403 });
  if (!user.emailVerified) return NextResponse.json({ ok: false, error: 'email-not-verified', hint: 'Xác thực email trước.' }, { status: 403 });

  // K13 · V9c — tiêu mã nguyên tử: UPDATE ... WHERE cùng lúc kiểm 4 cửa và tăng usedCount.
  // Nếu chưa đủ điều kiện phụ thuộc phiên (email khác, đã member, chế độ 2), rollback bằng transaction.
  const result = await prisma.$transaction(async (tx) => {
    const consume = await consumeInviteAtomic(code, tx);
    if (!consume.ok) return { kind: 'consume-fail' as const, err: consume.error };
    const invite = consume.invite;

    // K13 · V9 ràng buộc 2: nếu invite gắn email, người nhận phải chính email đó.
    if (invite.email && invite.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new Error('email-mismatch');
    }

    // Chế độ 2 (D121c): invite không gắn nhóm ⇒ không tạo Membership, không set cookie.
    // Người nhận sẽ được điều hướng sang /workspaces để tự tạo (dùng LẠI đường có sẵn).
    // K13-FIX-1 ①: đánh dấu acceptedByUserId ⇒ cổng POST /api/workspaces cho phép
    // đúng người này mở ĐÚNG 1 workspace. Chỉ set nếu chưa được đặt (idempotent).
    if (invite.workspaceId == null) {
      if (invite.acceptedByUserId == null) {
        await tx.invite.update({
          where: { code: invite.code },
          data: { acceptedByUserId: session.sub },
        });
      }
      return { kind: 'no-workspace' as const, invite };
    }

    const existing = await tx.membership.findUnique({ where: { userId_workspaceId: { userId: session.sub, workspaceId: invite.workspaceId } } });
    if (existing) {
      return { kind: 'already-member' as const, invite };
    }

    const hasAnyMembership = await tx.membership.count({ where: { userId: session.sub } });
    const isFirstMembership = hasAnyMembership === 0;

    await tx.membership.create({
      data: {
        userId: session.sub,
        workspaceId: invite.workspaceId,
        role: invite.invitedRole,
        canViewTeam: false,
        invitedBy: invite.invitedById,
        isDefault: isFirstMembership,
      },
    });
    // §HF-GRANT-MODEL · V4 · điểm 1 · seed Permission ngay trong tx (D183·D184).
    // D182 · TIÊU THỤ kết quả: await + gán vào biến để guard cú pháp verify.
    const seeded = await seedPermissionsForMembership(tx, {
      workspaceId: invite.workspaceId,
      userId: session.sub,
      role: invite.invitedRole,
    });
    return { kind: 'joined' as const, invite, isFirstMembership, seeded };
  }).catch((err: Error) => ({ kind: 'error' as const, message: err.message }));

  if (result.kind === 'consume-fail') {
    return NextResponse.json({ ok: false, error: `invite-${result.err}` }, { status: inviteErrorHttpStatus(result.err) });
  }
  if (result.kind === 'error' && result.message === 'email-mismatch') {
    return NextResponse.json({ ok: false, error: 'email-mismatch', hint: 'Lời mời gắn với email khác.' }, { status: 403 });
  }
  if (result.kind === 'error') {
    return NextResponse.json({ ok: false, error: 'accept-failed', reason: result.message }, { status: 500 });
  }

  const invite = result.invite;
  const workspace = invite.workspaceId
    ? await prisma.workspace.findUnique({ where: { id: invite.workspaceId }, select: { id: true, name: true, slug: true } })
    : null;

  if (result.kind === 'already-member' && invite.workspaceId != null) {
    await writeWorkspaceCookie(invite.workspaceId);
    return NextResponse.json({ ok: true, alreadyMember: true, workspace });
  }
  if (result.kind === 'no-workspace') {
    await audit(session, {
      action: 'INVITE.ACCEPT',
      target: 'workspace',
      targetId: null, // K13 ⑤ · CẤM bịa: workspaceId thật là null cho chế độ 2.
      meta: { code, role: invite.invitedRole, mode: 'new-ws-pending' },
      ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, needsNewWorkspace: true, invitedRole: invite.invitedRole });
  }
  if (result.kind === 'joined') {
    if (result.isFirstMembership && invite.workspaceId != null) await writeWorkspaceCookie(invite.workspaceId);
    await audit(session, {
      action: 'INVITE.ACCEPT',
      target: 'workspace',
      targetId: invite.workspaceId, // đã null-check ở kind='no-workspace' phía trên.
      meta: { code, role: invite.invitedRole },
      ip: ipFromRequest(req),
    });
    return NextResponse.json({ ok: true, workspace, role: invite.invitedRole });
  }
  return NextResponse.json({ ok: false, error: 'unknown' }, { status: 500 });
}
