// §HF-GRANT-MODEL · V4 · TẦNG GHI seed vào bảng Permission (D183·D184).
//
// Server-only wrapper cho hàm thuần `seedPermissionsForRole` (seed.mjs). MỘT
// HELPER MỘT CHỖ (RULE-3) — cả 4 điểm gắn seed (invites accept ×2 · members
// POST · members PATCH) tiêu thụ CÙNG hàm này. CẤM chép thân 4 lần.
//
// Ranh giới:
//   - Hàm thuần (seed.mjs) suy tập permKey — 0 I/O, test hành vi.
//   - Tầng này (seed-writer.ts) chạm Prisma — nhận `tx` (Prisma.TransactionClient
//     hoặc PrismaClient) từ caller, KHÔNG tự mở kết nối. Vì:
//     (a) điểm 1+2 nằm TRONG `$transaction` sẵn (accept/accept-with-password),
//         phải dùng cùng `tx` không mở nhánh mới;
//     (b) điểm 3+4 (members POST/PATCH) sẽ wrap `$transaction` (V4b · phương
//         án A) để seed và mutate Membership nguyên tử.
//
// D173/D174 · bất biến `workspaceId` giá trị thật — mọi query kèm cả 2 khoá.
// D182 · caller PHẢI TIÊU THỤ kết quả (await) — hàm trả `{ inserted }` để
// caller có bằng chứng chạy, không gọi rồi bỏ.
//
// Idempotent bằng `createMany({ skipDuplicates: true })` — dựa `@@unique
// ([workspaceId, userId, permKey])` của Permission. Chạy lại không nhân đôi,
// KHÔNG đè hàng có `grantedBy` khác NULL (skipDuplicates trên KHOÁ, không
// đụng cột grantedBy — bảo tồn audit trail của cấp tay).

import 'server-only';

import { prisma } from '../db';
import { PERMISSIONS_ALL } from './registry';
import { ROLE_DEFAULT_GRANTS } from './defaults';
import { seedPermissionsForRole } from './seed.mjs';

// Khuôn `invite-guard.ts:14` — prisma ĐÃ $extends ⇒ `Prisma.TransactionClient`
// default không khớp. Suy trực tiếp từ signature `$transaction` cho khớp
// runtime extended.
type PrismaTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Chấp cả extended PrismaClient và TransactionClient — đủ .permission.* API. */
type PrismaWriter = typeof prisma | PrismaTx;

/**
 * Seed hàng `Permission` (`grantedBy = null`) cho membership mới hoặc mới
 * đổi vai. Idempotent · KHÔNG đè grant tay (skipDuplicates).
 *
 * @returns `{ inserted }` — số hàng thực insert (0 = đã có đủ).
 */
export async function seedPermissionsForMembership(
  tx: PrismaWriter,
  args: { workspaceId: number; userId: number; role: string },
): Promise<{ inserted: number }> {
  const { workspaceId, userId, role } = args;
  const keys = seedPermissionsForRole(role, ROLE_DEFAULT_GRANTS, PERMISSIONS_ALL);
  if (keys.length === 0) return { inserted: 0 };

  const rows = keys.map((permKey) => ({
    workspaceId,
    userId,
    permKey,
    grantedBy: null,
  }));
  const result = await tx.permission.createMany({
    data: rows,
    skipDuplicates: true,
  });
  return { inserted: result.count };
}

/**
 * ĐỔI VAI ⇒ RESET (D183 vế 2): xoá MỌI hàng `Permission` của user trong
 * workspace (kể cả grant tay), rồi seed lại theo vai mới. Phải chạy trong
 * `$transaction` để nguyên tử — nửa chừng lỗi = mất sạch quyền.
 *
 * Caller DUY NHẤT: điểm 4 (members PATCH · khi `data.role` khiến bậc đổi).
 * Chỉ gọi khi bậc THỰC SỰ đổi (DoD #5c) — điểm 4 tự kiểm bên ngoài.
 */
export async function resetPermissionsForRoleChange(
  tx: PrismaWriter,
  args: { workspaceId: number; userId: number; newRole: string },
): Promise<{ deleted: number; inserted: number }> {
  const { workspaceId, userId, newRole } = args;
  const del = await tx.permission.deleteMany({
    where: { workspaceId, userId },
  });
  const seed = await seedPermissionsForMembership(tx, {
    workspaceId,
    userId,
    role: newRole,
  });
  return { deleted: del.count, inserted: seed.inserted };
}
