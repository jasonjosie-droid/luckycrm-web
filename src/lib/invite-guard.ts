// K13 · V9b · V9c — CHUNG hàm kiểm mã + hàm tiêu mã NGUYÊN TỬ.
// Nhà duy nhất cho luật kiểm invite (RULE-3). Cả /signup, /invite/[code]/accept,
// /invite/[code]/accept-with-password đều gọi từ đây.
//
// D122f · V9c: "kiểm và tăng phải nguyên tử, đừng đọc-rồi-ghi" — dùng UPDATE có WHERE
// so cột-cột (`usedCount < maxUses`) rồi RETURNING; 0 rows ⇒ mã hết cửa.
// Postgres serializable → hai người bấm cùng lúc chỉ một người thắng.

import { type Invite } from '@prisma/client';
import { prisma } from './db';

// Type của tham số callback trong prisma.$transaction — extended client (theo lib/db.ts).
// KHÔNG dùng Prisma.TransactionClient (default) vì prisma đã $extends ⇒ hai kiểu khác nhau.
export type PrismaTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export type InviteErrorCode = 'not-found' | 'revoked' | 'expired' | 'exhausted';

export async function validateInviteCode(
  code: string,
): Promise<{ ok: true; invite: Invite } | { ok: false; error: InviteErrorCode }> {
  const invite = await prisma.invite.findUnique({ where: { code } });
  if (!invite) return { ok: false, error: 'not-found' };
  if (invite.revokedAt) return { ok: false, error: 'revoked' };
  if (invite.expiresAt < new Date()) return { ok: false, error: 'expired' };
  if (invite.usedCount >= invite.maxUses) return { ok: false, error: 'exhausted' };
  return { ok: true, invite };
}

// Nguyên tử: UPDATE ... WHERE cùng lúc kiểm 4 cửa và tăng usedCount, RETURNING.
// 0 rows ⇒ tra lại bằng findUnique để phân loại lỗi.
// BẮT BUỘC chạy trong prisma.$transaction — nhận tx client, không nhận prisma global,
// để rollback (tạo user fail ⇒ usedCount tự khôi phục).
export async function consumeInviteAtomic(
  code: string,
  tx: PrismaTx,
): Promise<{ ok: true; invite: Invite } | { ok: false; error: InviteErrorCode }> {
  const rows = await tx.$queryRaw<Invite[]>`
    UPDATE "Invite"
       SET "usedCount" = "usedCount" + 1
     WHERE "code" = ${code}
       AND "revokedAt" IS NULL
       AND "expiresAt" > NOW()
       AND "usedCount" < "maxUses"
     RETURNING *
  `;
  if (rows.length === 1) return { ok: true, invite: rows[0] };
  const diag = await validateInviteCode(code);
  if (diag.ok) return { ok: false, error: 'exhausted' };
  return diag;
}

export function inviteErrorHttpStatus(err: InviteErrorCode): number {
  return err === 'not-found' ? 404 : 410;
}
