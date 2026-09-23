import { prisma } from './db';
import type { Session } from './auth';

export type AuditEntry = {
  action: string;
  target?: string;
  targetId?: string | number | null;
  meta?: Record<string, unknown>;
  ip?: string | null;
};

// KT K1c · D61+D68+D78 (2026-08-14): định tuyến bản ghi giữa 2 sổ.
//   → `SystemAuditLog` khi (a) session đang ở trạng thái Mastermind (D68 · isElevated=true
//     sau hidden slug + 2FA · elevation TTL) HOẶC (b) action = `ACCESS.RESTRICTED_ROUTE`
//     — auth.ts:166 ghi action này khi non-system probe trúng route Mastermind-only ⇒
//     targetId là chính tên trang ẩn, để ở `AuditLog` chung sẽ lộ ra khi Founder mở
//     `/audit-log` (D78) ⇒ vỡ D45 ("Founder không được biết Mastermind tồn tại").
//   → `AuditLog` chung: mọi thứ còn lại. Cụ thể giữ ở sổ chung (Founder PHẢI thấy):
//     `ACCESS.CID_PROBE` (dò CID — dữ liệu vận hành thường ngày · quản nhân sự) ·
//     `role.escalation.attempt` (vào trang có thật nhưng sai vai — Founder cần biết
//     để quản người). Cả hai action này không tự thân lộ Mastermind.
//
// Payload 2 bảng giống hệt shape (schema.prisma) ⇒ chỉ đổi bảng đích, không đổi data.
//
// K3b V7d · Chấp nhận optional `tx` (Prisma tx client) — cho callers cần ghi audit
// TRONG cùng $transaction với lệnh sửa (D91: "sửa được mà mất dấu là tệ hơn không cho sửa").
// Kiểu `unknown` vì Prisma extension type (typeof prisma) và TransactionClient type có
// khác nhau ở tầng InternalArgs; runtime hai loại đều expose auditLog/systemAuditLog.create.
// Caller nào truyền `tx` đều cast an toàn (async (tx) => audit(s, e, tx) trong $transaction).
// Backward-compat với 40+ caller cũ (tx=undefined ⇒ prisma root).
export async function audit(
  session: Session | null | undefined,
  entry: AuditEntry,
  tx?: unknown,
) {
  try {
    const data = {
      userId: session?.sub ?? null,
      userEmail: session?.email ?? null,
      action: entry.action,
      target: entry.target ?? null,
      targetId: entry.targetId == null ? null : String(entry.targetId),
      metaJson: entry.meta ? safeJson(entry.meta) : null,
      ipAddress: entry.ip ?? null,
    };
    const client = (tx ?? prisma) as unknown as {
      auditLog: { create: (args: { data: typeof data }) => Promise<unknown> };
      systemAuditLog: { create: (args: { data: typeof data }) => Promise<unknown> };
    };
    const goSystem = session?.isElevated === true || entry.action === 'ACCESS.RESTRICTED_ROUTE';
    if (goSystem) {
      await client.systemAuditLog.create({ data });
    } else {
      await client.auditLog.create({ data });
    }
  } catch (err) {
    // K3b V7d · Ghi audit trong $transaction: nếu ném lỗi, tx rollback theo — không
    // phải nuốt lỗi im lặng ở đó. Nhưng path cũ (tx=undefined) vẫn giữ hành vi log
    // + tiếp — không phá 40+ caller hiện tại.
    if (tx) throw err;
    console.error('[audit] failed', err);
  }
}

export async function auditAnon(action: string, meta: Record<string, unknown> = {}, ip?: string | null) {
  await audit(null, { action, meta, ip: ip ?? null });
}

function safeJson(o: unknown): string {
  try { return JSON.stringify(o); } catch { return JSON.stringify({ unserializable: true }); }
}

export function ipFromRequest(req: Request): string | null {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return null;
}
