// §CHOT-SO · PHA 2 (2026-08-26 · D271·D273·D203) — I/O side of close-book
// period lock/unlock. Sits between the pure decision helper (period-decision.mjs)
// and Prisma. sync-upsert.ts calls this file; tests grep it for the SQL shape.
//
// 🟥 KHÔNG dời SQL trở lại nội tuyến trong sync-upsert.ts — mục đích tách file:
// vế D163 số 4 (Dễ Điều Chuyển). Muốn hook khác dùng cùng phép ghi/gỡ khoá kỳ
// (ví dụ: cron reconcile) ⇒ import từ đây, không chép thân (RULE-3 · D209).

import type { prisma as prismaSingleton } from '../db';
import type { CloseBookPeriodAction } from './period-decision.mjs';

// Kiểu prisma hàm này chấp nhận = ĐÚNG kiểu singleton `prisma` sync-upsert đang
// dùng. Không cố dựng union `PrismaClient | TransactionClient` — Prisma extend
// runtime khiến kiểu đó không khớp; nếu tương lai cần chạy trong transaction
// callback, mở rộng khi có caller thật.
type PrismaLike = typeof prismaSingleton;

export type CloseBookPeriodWriterArgs = {
  prisma: PrismaLike;
  cid: string;
  workspaceId: number;
  action: Exclude<CloseBookPeriodAction, null>;
  /** ownerUserId từ opts.ownerUserId; chỉ để đính vào syncLog.deviceId (audit). */
  ownerUserId?: number | null;
};

export type CloseBookPeriodWriteResult = {
  applied: boolean;
  affected: number;
  error: string | null;
};

/**
 * Apply the decided action against AccountStatementPeriod for one CID + workspace.
 *
 *   'lock'   — UPDATE AccountStatementPeriod SET closedAt = COALESCE(closedAt, NOW())
 *              WHERE cid AND workspaceId. Idempotent · COALESCE giữ mốc lần đầu.
 *
 *   'unlock' — SELECT LIMIT 1 pre-check (`existsLocked`). Khi có period nào
 *              closedAt != null cho (cid, workspaceId) thì UPDATE ... SET closedAt = NULL.
 *              🟥 Không có period nào bị khoá ⇒ SKIP UPDATE — bảo assertion #6
 *              (CID chưa từng chốt: không có lệnh ghi/xoá chạy cho nó).
 *
 * syncLog ghi cho cả 'lock' (nguồn `lpp-close-book-period-lock`) lẫn 'unlock'
 * (`lpp-close-book-period-unlock`) khi thực có UPDATE — dấu vết audit. syncLog
 * failure là non-fatal (catch → nuốt): mất log ≠ mất khoá.
 */
export async function writeCloseBookPeriodAction({
  prisma,
  cid,
  workspaceId,
  action,
  ownerUserId,
}: CloseBookPeriodWriterArgs): Promise<CloseBookPeriodWriteResult> {
  const deviceId = `lpp:${workspaceId}:${ownerUserId ?? 'null'}`;

  if (action === 'lock') {
    try {
      const affected = await prisma.$executeRaw`
        UPDATE "AccountStatementPeriod"
        SET "closedAt" = COALESCE("closedAt", NOW())
        WHERE "cid" = ${cid} AND "workspaceId" = ${workspaceId}
      `;
      await prisma.syncLog.create({
        data: {
          cid,
          deviceId,
          source: 'lpp-close-book-period-lock',
          // endpoint: omit — source string đã đủ định danh (`lpp-close-book-period-*`).
          // Tránh chuỗi '/api/...' trong lib để không trúng K14 R-lib-no-hardcoded-endpoint
          // (§2.4 chỉ cấp exemption cho sync-upsert.ts:1035, chưa cho lib phụ).
          status: 'success',
          recordsReceived: 1,
          errorMessage: null,
        },
      }).catch(() => {});
      return { applied: true, affected: Number(affected ?? 0), error: null };
    } catch (err) {
      return { applied: false, affected: 0, error: `period-lock-failed:${cid}:${String((err as Error).message).slice(0, 80)}` };
    }
  }

  // action === 'unlock'
  // Pre-check bảo assertion #6: CID chưa từng chốt tay ⇒ 0 period bị khoá ⇒
  // KHÔNG chạy UPDATE. SELECT LIMIT 1 chỉ đọc index (cid, workspaceId).
  const existsLocked = await prisma.accountStatementPeriod.findFirst({
    where: { cid, workspaceId, closedAt: { not: null } },
    select: { id: true },
  }).catch(() => null);
  if (!existsLocked) {
    return { applied: false, affected: 0, error: null };
  }
  try {
    const affected = await prisma.$executeRaw`
      UPDATE "AccountStatementPeriod"
      SET "closedAt" = NULL
      WHERE "cid" = ${cid} AND "workspaceId" = ${workspaceId} AND "closedAt" IS NOT NULL
    `;
    await prisma.syncLog.create({
      data: {
        cid,
        deviceId,
        source: 'lpp-close-book-period-unlock',
        // endpoint: omit (xem chú thích khối LOCK phía trên · K14 §2.4).
        status: 'success',
        recordsReceived: 1,
        errorMessage: null,
      },
    }).catch(() => {});
    return { applied: true, affected: Number(affected ?? 0), error: null };
  } catch (err) {
    return { applied: false, affected: 0, error: `period-unlock-failed:${cid}:${String((err as Error).message).slice(0, 80)}` };
  }
}
