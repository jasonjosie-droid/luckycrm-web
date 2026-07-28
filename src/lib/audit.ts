import { prisma } from './db';
import type { Session } from './auth';

export type AuditEntry = {
  action: string;
  target?: string;
  targetId?: string | number | null;
  meta?: Record<string, unknown>;
  ip?: string | null;
};

export async function audit(session: Session | null | undefined, entry: AuditEntry) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: session?.sub ?? null,
        userEmail: session?.email ?? null,
        action: entry.action,
        target: entry.target ?? null,
        targetId: entry.targetId == null ? null : String(entry.targetId),
        metaJson: entry.meta ? safeJson(entry.meta) : null,
        ipAddress: entry.ip ?? null,
      },
    });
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
