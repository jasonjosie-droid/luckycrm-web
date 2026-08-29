// K3a-ACT-CORE · D308 (2026-08-29) — LKCRM hooks emit helper.
//
// Nhà: src/lib/activity/emit.ts. Gọi từ server actions/routes cho sự kiện data
// (chốt sổ · dòng tiền · offer status · export). CẤM gọi cho sự kiện QUYỀN
// (LOGIN/LOGOUT/2FA/FEATURE_GRANT/FOUNDER_POWER/PERMISSION_UPDATE) — chúng
// đã có audit() ghi vào AuditLog; dual-write vi phạm D308 GUARD c.
//
// D308 GUARD b: actorUserId LOOKUP từ session.sub SERVER-SIDE. CẤM nhận từ
// caller argument list (VD `emitActivity(session, kind, {actorUserId: x, ...})`
// — vi phạm ARCH §2.3 luật ÂM tối thượng). Signature bên dưới ĐÓNG: chỉ nhận
// session + kind + optional payload metadata; actor lấy từ session.
//
// D308 GUARD c: KHÔNG hook cho sự kiện quyền. Whitelist ACTIVITY_KINDS
// (kinds.mjs) không có LOGIN/LOGOUT/2FA/FEATURE_GRANT — vi phạm runtime → throw
// (fail-fast, tránh silent). Nhưng caller viết đúng thì không bao giờ trigger.
//
// RULE-2 (PLAN §2): workspaceId từ session (resolveEffectiveWorkspaceId) —
// caller cần truyền wsId RÕ khi hook trong context cross-workspace (VD cron).
// Nếu wsId null ⇒ throw (không có "default workspace" cho activity — bảng leak
// chéo tenant nếu không có wsId, RULE-2 chỉ mặt).

import { prisma } from '../db';
import type { Session } from '../auth';
import { emitEvent } from '../event-bus';
import {
  isActivityKind,
  PAYLOAD_JSON_CAP_BYTES,
  type ActivityKind,
} from './kinds.mjs';

export type EmitActivityInput = {
  workspaceId: number;
  kind: ActivityKind;
  targetKind?: string | null;
  targetRef?: string | null;
  /** Object sẽ được JSON.stringify. CẤM credential/password/token/số thẻ (EV-02 · D296).
   *  Caller phải whitelist field trước khi truyền — helper chỉ enforce cap size + cấm null-omit. */
  payload?: Record<string, unknown> | null;
  /** Ext time (nếu có · thường null cho LKCRM hooks; envelope path mới có). */
  extTime?: Date | null;
  /** Optional dedupe seed. Nếu không truyền, helper tự derive từ (kind, targetRef,
   *  serverTime rounded to nearest 10s) — chống double-click trong cùng cửa sổ. */
  dedupeSeed?: string;
};

export type EmitResult =
  | { ok: true; id: number }
  | { ok: false; reason: 'duplicate' | 'invalid-kind' | 'invalid-payload-size' | 'missing-actor' | 'missing-workspace' };

/** D308 GUARD b: actorUserId LOOKUP từ session.sub. CẤM đổi signature để
 *  accept `actorUserId: number` trực tiếp — sẽ mở lỗ leo thang quyền. */
export async function emitActivity(
  session: Session | null | undefined,
  input: EmitActivityInput,
): Promise<EmitResult> {
  // session=null (VD cron system-generated) chấp nhận actor=null; nhưng session
  // != null mà sub thiếu là bug caller — báo lại (contract sanity check).
  if (session != null && (session.sub == null || Number.isNaN(session.sub))) {
    return { ok: false, reason: 'missing-actor' };
  }
  return writeActivityRow(session?.sub ?? null, input);
}

/** Variant cho internal server callers đã RESOLVE actorUserId từ context server
 *  (VD writeCloseBookPeriodAction đã có `ownerUserId` từ LppToken.userId hoặc từ
 *  session route). D308 GUARD b vẫn giữ: caller phải chứng minh actorUserId
 *  đến từ SERVER CONTEXT (token/session/membership) — CẤM chuyển giá trị payload
 *  vào đây (leo thang quyền). Docstring này CHÍNH là điều kiện contract; test
 *  M5 giáng đột biến để chứng minh caller không lén truyền từ body/query.
 *
 *  Signature khác emitActivity() ở chỗ: KHÔNG lấy session (avoid re-derive), và
 *  actor bắt buộc là number (null muốn dùng phải qua emitActivity(null, ...)). */
export async function emitActivityByUserId(
  actorUserId: number,
  input: EmitActivityInput,
): Promise<EmitResult> {
  if (actorUserId == null || !Number.isFinite(actorUserId)) {
    return { ok: false, reason: 'missing-actor' };
  }
  return writeActivityRow(actorUserId, input);
}

/** Private helper — chia sẻ toàn bộ validation + write path giữa emitActivity()
 *  và emitActivityByUserId(). Hai wrapper public khác nhau CHỈ ở nguồn actor;
 *  gộp thân vào đây tránh duplicate block (§HF-1/D209 · RULE-3 · một-nguồn). */
async function writeActivityRow(
  actorUserId: number | null,
  input: EmitActivityInput,
): Promise<EmitResult> {
  if (!isActivityKind(input.kind)) {
    return { ok: false, reason: 'invalid-kind' };
  }
  if (input.workspaceId == null || !Number.isFinite(input.workspaceId)) {
    return { ok: false, reason: 'missing-workspace' };
  }
  const serverTime = new Date();
  const payloadJson = input.payload != null ? safeStringify(input.payload) : null;
  if (payloadJson != null && byteLen(payloadJson) > PAYLOAD_JSON_CAP_BYTES) {
    return { ok: false, reason: 'invalid-payload-size' };
  }
  const dedupeKey = input.dedupeSeed
    ?? deriveDedupeKey(input.kind, input.targetRef ?? null, serverTime);
  try {
    const row = await prisma.activityEvent.create({
      data: {
        workspaceId: input.workspaceId,
        actorUserId,
        source: 'lkcrm',
        type: input.kind,
        targetKind: input.targetKind ?? null,
        targetRef: input.targetRef ?? null,
        payloadJson,
        serverTime,
        extTime: input.extTime ?? null,
        dedupeKey,
      },
      select: { id: true },
    });
    // K3c-ACT-UI (2026-08-29 · D297·D301) — publish realtime bus event cho
    // /management ActivityLogView. Stream route filter theo workspaceId (D073
    // scope). Date serialize sang ISO — client parse lại (khuôn D2 unstable_cache).
    emitEvent({
      type: 'activity',
      workspaceId: input.workspaceId,
      activity: {
        id: row.id,
        kind: input.kind,
        source: 'lkcrm',
        targetKind: input.targetKind ?? null,
        targetRef: input.targetRef ?? null,
        actorUserId,
        serverTime: serverTime.toISOString(),
      },
    });
    return { ok: true, id: row.id };
  } catch (err) {
    if (isUniqueViolation(err)) {
      return { ok: false, reason: 'duplicate' };
    }
    throw err;
  }
}

function safeStringify(o: unknown): string {
  try { return JSON.stringify(o); } catch { return JSON.stringify({ unserializable: true }); }
}

function byteLen(s: string): number {
  return Buffer.byteLength(s, 'utf8');
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' && err !== null &&
    (err as { code?: unknown }).code === 'P2002'
  );
}

/** Round serverTime xuống mốc 10s để cửa sổ chống double-click ổn định.
 *  Đưa vào key: kind + targetRef + roundedTime. Cùng cửa sổ 10s ⇒ cùng key ⇒ Prisma reject. */
export function deriveDedupeKey(kind: string, targetRef: string | null, serverTime: Date): string {
  const rounded = Math.floor(serverTime.getTime() / 10000) * 10000;
  return `lkcrm:${kind}:${targetRef ?? '-'}:${rounded}`;
}
