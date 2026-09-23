// §CHOT-SO-SERVER · D278 + D288 (2026-08-28) — cửa quyền gỡ khoá kỳ chốt sổ.
//
// PREDICATE THUẦN — TRẢ boolean. F8 (§6-CHAM): file này CẤM SET closedAt trực
// tiếp. Việc gỡ vẫn qua `writeCloseBookPeriodAction(action='unlock', ...)` —
// [E] assertion "ONE writer cho AccountStatementPeriod.closedAt" (khối ②) GIỮ.
//
// D278 khai bậc: FOUNDER hoặc LEADER trong workspace HOẶC STAFF sở hữu CID.
// SYSTEM là trạng thái, không lưu ở Membership.role — nó KẾ THỪA (bậc thang
// SYSTEM ⊃ FOUNDER ⊃ LEADER ⊃ STAFF · ARCH §2.3). Cửa này nhận danh tính TỪ
// PHIÊN qua token — CẤM đọc role/wsId từ tham số request (ARCH §2.3 luật âm
// tối thượng).
//
// D278 GUARD "CẤM predicate ownership thứ hai": ta dùng `ownCidWhere` export
// từ `access.ts` — chép hai dòng OR vào đây = vi phạm, sẽ đỏ ở review.

import type { prisma as prismaSingleton } from '../db';
import { ownCidWhere } from '../access';

// Cùng khuôn `PrismaLike` với period-writer.ts — Prisma extend runtime tạo type
// `DynamicClientExtensionThis` không assignable về `PrismaClient` narrow; nhận
// đúng kiểu singleton mà sync-upsert đang truyền vào.
type PrismaLike = typeof prismaSingleton;

// D278 body khai bậc "FOUNDER, LEADER or the owning STAFF". SYSTEM kế thừa
// (bậc thang SYSTEM ⊃ FOUNDER).
const CLEARING_ROLES = new Set(['FOUNDER', 'LEADER']);

export type CanClearCloseBookLockArgs = {
  prisma: PrismaLike;
  /** Owner của phiên (từ resolveLppToken.userId; opaque ⇒ CẤM gọi hàm này). */
  userId: number;
  /** Scope workspace của khoá — không thể suy từ CID vì CID có thể xuyên nhiều ws (revealed). */
  workspaceId: number;
  /** CID cần gỡ khoá. */
  cid: string;
  /** Employee id gắn với phiên (nếu có) — nhánh assignedEmployeeId của ownCidWhere. */
  employeeId?: number | null;
};

/**
 * TRẢ true khi user được gỡ khoá kỳ cho (cid, workspaceId).
 *
 * Luật gỡ (D278):
 *   (a) Membership.role ∈ {FOUNDER, LEADER} trong ĐÚNG workspaceId đó, HOẶC
 *   (b) STAFF sở hữu CID theo predicate own-CID CÓ SẴN (ownCidWhere).
 *
 * Danh tính RESOLVE từ phiên (userId + workspaceId + optionally employeeId).
 * Không có Membership cho (userId, workspaceId) ⇒ FALSE (dù isElevated cũng đi qua
 * đây — SYSTEM kế thừa: seed đảm bảo Membership tương ứng, không có = block).
 *
 * `User.isSystem` (Mastermind) KHÔNG được đọc ở đây — SYSTEM là trạng thái phiên,
 * và cửa này nhận identity ĐÃ resolve. Cửa gọi hàm này KHÔNG bao giờ nhận
 * `isElevated: boolean` từ tham số (đó là claim của caller · ARCH §2.3 luật âm).
 */
export async function canClearCloseBookLock({
  prisma,
  userId,
  workspaceId,
  cid,
  employeeId = null,
}: CanClearCloseBookLockArgs): Promise<boolean> {
  // (a) role gate — cùng workspace.
  const membership = await prisma.membership.findUnique({
    where: { userId_workspaceId: { userId, workspaceId } },
    select: { role: true },
  });
  if (!membership) return false; // không có chân trong ws ⇒ không gỡ được kỳ ở ws đó.
  if (CLEARING_ROLES.has(membership.role)) return true;

  // (b) STAFF sở hữu CID — REUSE ownCidWhere (D278 GUARD).
  // Neo thêm workspaceId để tránh gỡ chéo tenant khi reveal-set mở CID sang ws
  // khác (sharedWorkspaces). Ownership + workspace scope PHẢI đi cùng nhau.
  const owned = await prisma.googleAdsAccount.findFirst({
    where: {
      AND: [
        { cid, workspaceId },
        ownCidWhere({ userId, employeeId }),
      ],
    },
    select: { id: true },
  });
  return !!owned;
}
