import { prisma } from './db';
import type { Session } from './auth';

export type AuditEntry = {
  action: string;
  target?: string;
  targetId?: string | number | null;
  meta?: Record<string, unknown>;
  ip?: string | null;
};

// Block 3 (D466 · single AuditLog path): every audit row goes to the ONE `AuditLog`
// table. The former two-ledger routing — a `SystemAuditLog` branch taken when the
// session was elevated (D61/D68/D78) or the action was `ACCESS.RESTRICTED_ROUTE` —
// is removed: there is no second, single-reader ledger and no isElevated-gated write.
// (The RESTRICTED_ROUTE tripwire that fed that branch was already removed in Block 1
// · D459.) Ordinary AuditLog is the only audit surface going forward.
//
// K3b V7d · Chấp nhận optional `tx` (Prisma tx client) — cho callers cần ghi audit
// TRONG cùng $transaction với lệnh sửa (D91: "sửa được mà mất dấu là tệ hơn không cho sửa").
// Kiểu `unknown` vì Prisma extension type (typeof prisma) và TransactionClient type có
// khác nhau ở tầng InternalArgs; runtime cả hai đều expose auditLog.create.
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
    };
    await client.auditLog.create({ data });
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
