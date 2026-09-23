// K13-FIX-1 (D121c) — cổng POST /api/workspaces: 3 đường mở, 1 chỗ khai.
// Nguồn thuần: 0 node:*, 0 prisma — nhận input đã đo sẵn (isElevated, hasFounderMembership,
// unopenedNewWsInviteId). Server-side gọi hàm này sau khi query 3 số đó.
//
// Bất biến (D121c · FIX-1 ①):
//   1. isElevated                      ⇒ mở (bypass)
//   2. có membership FOUNDER bất kỳ  ⇒ mở (đường cũ K11 · người dùng đã ở trong hệ)
//   3. có Invite (workspaceId=NULL   ⇒ mở ĐÚNG 1 lần (chế độ 2 "tự mở nhóm riêng")
//      + acceptedByUserId=user       — mở xong route set openedWorkspaceId,
//      + openedWorkspaceId=NULL      lần sau `unopenedNewWsInviteId` sẽ NULL ⇒ đóng.
//      + revokedAt=NULL)
// CẤM mở rộng thành "ai đăng nhập cũng tạo được" hoặc "bất kỳ invite nào" (D121c).

export function canOpenOwnWorkspace(input) {
  if (input == null) return false;
  if (input.isElevated === true) return { ok: true, reason: 'system' };
  if (input.hasFounderMembership === true) return { ok: true, reason: 'founder-membership' };
  if (typeof input.unopenedNewWsInviteId === 'number' && input.unopenedNewWsInviteId > 0) {
    return { ok: true, reason: 'new-ws-invite', inviteCode: input.inviteCode ?? null };
  }
  return { ok: false, reason: 'no-gate' };
}
