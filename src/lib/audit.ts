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
//   → `SystemAuditLog` khi (a) session đang ở trạng thái Mastermind (D68 · isSystem=true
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
export async function audit(session: Session | null | undefined, entry: AuditEntry) {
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
    const goSystem = session?.isSystem === true || entry.action === 'ACCESS.RESTRICTED_ROUTE';
    if (goSystem) {
      await prisma.systemAuditLog.create({ data });
    } else {
      await prisma.auditLog.create({ data });
    }
  } catch (err) {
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
