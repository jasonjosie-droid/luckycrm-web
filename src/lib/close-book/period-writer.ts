// §CHOT-SO · PHA 2 (2026-08-26 · D271·D273·D203) — I/O side of close-book
// period lock/unlock. Sits between the pure decision helper (period-decision.mjs)
// and Prisma. sync-upsert.ts calls this file; tests grep it for the SQL shape.
//
// 🟥 KHÔNG dời SQL trở lại nội tuyến trong sync-upsert.ts — mục đích tách file:
// vế D163 số 4 (Dễ Điều Chuyển). Muốn hook khác dùng cùng phép ghi/gỡ khoá kỳ
// (ví dụ: cron reconcile) ⇒ import từ đây, không chép thân (RULE-3 · D209).

import type { prisma as prismaSingleton } from '../db';
import type { CloseBookPeriodAction } from './period-decision.mjs';
// K3a-ACT-CORE · D308 (2026-08-29) — nhật ký hoạt động cho close-book actions.
// Hook tại WRITER là nhà chung một-nguồn (D209/RULE-3): cả LPP-path (sync-upsert
// records/items loop) lẫn LKCRM route/action tương lai đều đi qua đây → 1 chỗ
// emit. Dedupe by (kind, cid, serverTime rounded 10s) chống double-emit trong
// cùng envelope tick.
import { emitActivityByUserId } from '../activity/emit';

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
  /**
   * ownerUserId từ opts.ownerUserId (resolveLppToken.userId cho authenticated).
   * — 'lock' path: stamp vào cột `closedByUserId` (§CHOT-SO-SERVER · D277 · COALESCE
   *   first-close-wins theo tiền lệ sync-upsert.ts:1021-1028). Opaque không đi vào
   *   nhánh này (decideCloseBookPeriodAction trả null cho opaque). null literal
   *   cast ::int cho khớp cột INTEGER.
   * — 'unlock' path: KHÔNG đọc — SET NULL luôn cả `closedByUserId` (mất khoá =
   *   mất record ai chốt; ghi lại phải qua 'lock' round mới).
   * — Cũng đính vào syncLog.deviceId (audit).
   */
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
      // §CHOT-SO-SERVER · D277 (2026-08-28) — cột `closedByUserId` mới, cùng
      // COALESCE first-close-wins theo tiền lệ sync-upsert.ts:1021-1028.
      // ownerUserId undefined ⇒ null literal, cast ::int cho khớp cột INTEGER.
      const affected = await prisma.$executeRaw`
        UPDATE "AccountStatementPeriod"
        SET "closedAt"       = COALESCE("closedAt", NOW()),
            "closedByUserId" = COALESCE("closedByUserId", ${ownerUserId ?? null}::int)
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
      // K3a-ACT-CORE · D308 — emit CLOSE_BOOK_LOCK sau writer success. ownerUserId
      // đã RESOLVE server-side (LppToken hoặc session route). Dedupe 10s window
      // chống double-emit khi cùng CID chạy items+records path cùng envelope.
      // Number(affected)===0 nghĩa là idempotent no-op (COALESCE giữ mốc cũ) —
      // vẫn emit vì hành động USER là "bấm chốt", không phải state change.
      if (ownerUserId != null) {
        try {
          await emitActivityByUserId(ownerUserId, {
            workspaceId,
            kind: 'CLOSE_BOOK_LOCK',
            targetKind: 'cid',
            targetRef: cid,
            payload: { affected: Number(affected ?? 0) },
          });
        } catch { /* non-fatal — mất activity ≠ mất khoá */ }
      }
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
    // §CHOT-SO-SERVER · D277 (2026-08-28) — SET NULL cả `closedByUserId` cùng
    // `closedAt`. Mất khoá = mất record ai chốt; ghi lại chỉ qua 'lock' round mới.
    const affected = await prisma.$executeRaw`
      UPDATE "AccountStatementPeriod"
      SET "closedAt"       = NULL,
          "closedByUserId" = NULL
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
    // K3a-ACT-CORE · D308 — emit CLOSE_BOOK_UNLOCK sau writer success. Chỉ vào
    // đây khi existsLocked+affected>0 (pre-check ngay trên đã trả về nếu skip).
    if (ownerUserId != null) {
      try {
        await emitActivityByUserId(ownerUserId, {
          workspaceId,
          kind: 'CLOSE_BOOK_UNLOCK',
          targetKind: 'cid',
          targetRef: cid,
          payload: { affected: Number(affected ?? 0) },
        });
      } catch { /* non-fatal */ }
    }
    return { applied: true, affected: Number(affected ?? 0), error: null };
  } catch (err) {
    return { applied: false, affected: 0, error: `period-unlock-failed:${cid}:${String((err as Error).message).slice(0, 80)}` };
  }
}

// §CHOT-SO-SERVER · D288 GUARD (2026-08-28) — records path unlock DENIED audit.
// Khi decideCloseBookReopen ⇒ 'unlock-request' NHƯNG canClearCloseBookLock ⇒
// FALSE, cửa BỎ QUA request và log RIÊNG — đếm, không im (ARCH §8.2 · "cửa dữ
// liệu phải có người ghi", vế phủ định cũng ghi).
//
// KHÔNG chạm `AccountStatementPeriod.closedAt` — assertion [E] "ONE writer"
// GIỮ. Chỉ ghi syncLog. syncLog failure là non-fatal (catch → nuốt) — mất log
// ≠ vỡ hành vi.
export async function logCloseBookUnlockDenied({
  prisma,
  cid,
  workspaceId,
  ownerUserId,
}: {
  prisma: PrismaLike;
  cid: string;
  workspaceId: number;
  ownerUserId?: number | null;
}): Promise<void> {
  const deviceId = `lpp:${workspaceId}:${ownerUserId ?? 'null'}`;
  await prisma.syncLog.create({
    data: {
      cid,
      deviceId,
      source: 'lpp-close-book-period-unlock-denied',
      status: 'success', // request nhận + xử lý xong; "denied" là kết quả xử lý, không phải lỗi
      recordsReceived: 1,
      errorMessage: null,
    },
  }).catch(() => {});
}

// §CHOT-SO-SERVER · FIX-D rev4 · D289 (2026-08-28) — records path LOCK DENIED audit.
// Đối xứng `logCloseBookUnlockDenied` — khi `decideCloseBookLockRecord ⇒ 'lock-request'`
// NHƯNG `canClearCloseBookLock ⇒ FALSE`, cửa BỎ QUA request và log RIÊNG. Đếm,
// không im (ARCH §8.2). Dấu vết audit tách bạch với unlock-denied ⇒ operator
// đọc SyncLog biết ngay ai bị chặn ở đường nào.
//
// KHÔNG chạm `AccountStatementPeriod` — assertion [E] "ONE writer cho closedAt"
// GIỮ. Chỉ ghi SyncLog. syncLog failure là non-fatal.
export async function logCloseBookLockDenied({
  prisma,
  cid,
  workspaceId,
  ownerUserId,
}: {
  prisma: PrismaLike;
  cid: string;
  workspaceId: number;
  ownerUserId?: number | null;
}): Promise<void> {
  const deviceId = `lpp:${workspaceId}:${ownerUserId ?? 'null'}`;
  await prisma.syncLog.create({
    data: {
      cid,
      deviceId,
      source: 'lpp-close-book-period-lock-denied',
      status: 'success',
      recordsReceived: 1,
      errorMessage: null,
    },
  }).catch(() => {});
}
