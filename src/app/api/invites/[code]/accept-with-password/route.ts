import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { writeWorkspaceCookie } from '@/lib/workspace';
import { getSession, signSession, setSessionCookie } from '@/lib/auth';
import { auditAnon, ipFromRequest } from '@/lib/audit';
import { consumeInviteAtomic, validateInviteCode, inviteErrorHttpStatus } from '@/lib/invite-guard';
import { PASSWORD_MIN_LENGTH, isPasswordAcceptable } from '@/lib/password-policy.mjs';
import { rateLimitCheck, ipFromHeaders } from '@/lib/rate-limit';
// §HF-GRANT-MODEL · V4 · điểm 2 · seed hàng Permission trong CÙNG tx với
// `tx.membership.create` (nguyên tử với `tx.user.create` + invite consume).
import { seedPermissionsForMembership } from '@/lib/permissions/seed-writer';

export const runtime = 'nodejs';

// K13 · V9 (D122c) — cửa nhận lời mời CHƯA đăng nhập.
// Ràng buộc bất biến (5 điểm ở prompt · MASTER thêm):
//   1. Invite loại này gắn ĐÚNG một email.
//   2. Tài khoản sinh ra mang chính email của lời mời (người bấm KHÔNG gõ email khác).
//   3. Dùng một lần · tôn trọng hạn dùng · đã dùng/thu hồi → từ chối.
//   4. Email đã có tài khoản → 409, chuyển sang luồng đăng nhập rồi /accept.
//   5. Invite KHÔNG gắn email (mã chuyển tay) → 400, giữ đường cũ (đăng nhập sẵn).
// Luật kiểm mã DÙNG CHUNG với /signup (RULE-3) qua invite-guard.ts.
export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  // K13-FIX-1 ② — cửa vô danh + tạo tài khoản ⇒ BẮT BUỘC có phanh (RULE-3, khuôn signup).
  // Đây là endpoint duy nhất trong hệ có bộ ba "không cần đăng nhập + tạo được tài khoản
  // + trả 3 mã lỗi phân biệt được" — không phanh = máy dò invite/email cho người ngoài.
  const rl = rateLimitCheck(`invite-accept-pwd|${ipFromHeaders(req)}`, { limit: 10, windowMs: 15 * 60 * 1000 });
  if (!rl.ok) return NextResponse.json({ ok: false, error: 'rate-limited', resetInSec: Math.ceil(rl.resetIn / 1000) }, { status: 429 });

  const { code } = await params;
  const body = await req.json().catch(() => ({}));
  const password = String(body?.password || '');
  const name = String(body?.name || '').trim();
  if (!isPasswordAcceptable(password)) {
    return NextResponse.json({ ok: false, error: 'password-too-short', min: PASSWORD_MIN_LENGTH }, { status: 400 });
  }
  if (name.length < 2 || name.length > 60) {
    return NextResponse.json({ ok: false, error: 'invalid-name' }, { status: 400 });
  }

  // Đã đăng nhập rồi ⇒ điều hướng sang cửa /accept cũ (RULE-3: một đường nhận lời mời,
  // phân nhánh theo phiên; CẤM mở cửa thứ hai làm cùng việc).
  const existing = await getSession();
  if (existing) {
    return NextResponse.json({ ok: false, error: 'already-authenticated', hint: 'Dùng POST /api/invites/[code]/accept.' }, { status: 400 });
  }

  // Preview invite để biết có gắn email không (ràng buộc 5). Chưa tăng usedCount.
  const preview = await validateInviteCode(code);
  if (!preview.ok) {
    return NextResponse.json({ ok: false, error: `invite-${preview.error}` }, { status: inviteErrorHttpStatus(preview.error) });
  }
  const invite = preview.invite;
  if (!invite.email) {
    return NextResponse.json({ ok: false, error: 'invite-code-only', hint: 'Lời mời này không gắn email. Đăng nhập rồi mở link mời.' }, { status: 400 });
  }
  // Ràng buộc 4: email đã có tài khoản.
  const emailLower = invite.email.toLowerCase();
  const dup = await prisma.user.findUnique({ where: { email: emailLower }, select: { id: true } });
  if (dup) {
    return NextResponse.json({ ok: false, error: 'email-exists', hint: 'Đăng nhập rồi mở link mời.' }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const result = await prisma.$transaction(async (tx) => {
    // V9c · tiêu mã NGUYÊN TỬ ngay trong tx — hai người bấm cùng lúc chỉ 1 thắng.
    const consume = await consumeInviteAtomic(code, tx);
    if (!consume.ok) throw new Error(`invite-${consume.error}`);
    const fresh = consume.invite;
    if (!fresh.email || fresh.email.toLowerCase() !== emailLower) throw new Error('invite-mutated');

    const user = await tx.user.create({
      data: {
        email: emailLower,
        passwordHash,
        name,
        role: 'STAFF', // Vai USER (toàn hệ). Bậc trong nhóm nằm ở Membership.role.
        emailVerified: true, // link mời đã chứng minh đọc được hộp thư (V9 · D122c).
        status: 'ACTIVE',
      },
      select: { id: true, email: true, name: true, role: true },
    });

    let membership: { workspaceId: number } | null = null;
    if (fresh.workspaceId != null) {
      const m = await tx.membership.create({
        data: {
          userId: user.id,
          workspaceId: fresh.workspaceId,
          role: fresh.invitedRole,
          canViewTeam: false,
          invitedBy: fresh.invitedById,
          isDefault: true,
        },
        select: { workspaceId: true },
      });
      membership = m;
      // §HF-GRANT-MODEL · V4 · điểm 2 · seed Permission trong cùng tx (D183·D184).
      // D182 · TIÊU THỤ kết quả (await) — nửa chừng lỗi = rollback cả membership.
      await seedPermissionsForMembership(tx, {
        workspaceId: fresh.workspaceId,
        userId: user.id,
        role: fresh.invitedRole,
      });
    } else {
      // K13-FIX-1 ① · chế độ 2: đánh dấu acceptedByUserId cho cổng POST /api/workspaces.
      await tx.invite.update({
        where: { code: fresh.code },
        data: { acceptedByUserId: user.id },
      });
    }
    return { user, invite: fresh, membership };
  }).catch((err: Error) => ({ error: err.message }));

  if ('error' in result) {
    if (result.error.startsWith('invite-')) {
      return NextResponse.json({ ok: false, error: result.error }, { status: 410 });
    }
    return NextResponse.json({ ok: false, error: 'accept-failed', reason: result.error }, { status: 500 });
  }

  const { user, invite: fresh, membership } = result;
  const token = await signSession({ sub: user.id, email: user.email, name: user.name, role: user.role });
  await setSessionCookie(token);
  if (membership) await writeWorkspaceCookie(membership.workspaceId);

  await auditAnon('INVITE.ACCEPT_WITH_PASSWORD', {
    code,
    userId: user.id,
    email: user.email,
    workspaceId: fresh.workspaceId, // null hợp lệ (chế độ 2, cấm bịa).
    invitedRole: fresh.invitedRole,
    mode: fresh.workspaceId == null ? 'new-ws-pending' : 'joined',
  }, ipFromRequest(req));

  return NextResponse.json({
    ok: true,
    user,
    needsNewWorkspace: fresh.workspaceId == null,
    joinedWorkspaceId: membership?.workspaceId ?? null,
    invitedRole: fresh.invitedRole,
  });
}
