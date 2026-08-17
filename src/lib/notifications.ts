import { prisma } from './db';
import { sendEmail, buildAlertEmail, emailConfigured, emailShell, EMAIL_PALETTE } from './email';
import { log } from './logger';
import { emitEvent } from './event-bus';

export type NotifyKind = 'ALERT' | 'MENTION' | 'REPORT' | 'SYSTEM';
export type Severity = 'INFO' | 'WATCH' | 'ACTION' | 'URGENT';

export type NotifyInput = {
  kind: NotifyKind;
  severity?: Severity;
  title: string;
  body?: string;
  link?: string;
  refType?: string;
  refId?: string | number;
  email?: boolean; // send email too (default: severity >= ACTION)
};

function deriveSeverity(s?: Severity): Severity { return s || 'INFO'; }

function shouldEmail(input: NotifyInput): boolean {
  if (input.email === false) return false;
  if (input.email === true) return true;
  const s = deriveSeverity(input.severity);
  return s === 'ACTION' || s === 'URGENT';
}

export async function notifyUser(userId: number, input: NotifyInput) {
  const data = {
    userId,
    kind: input.kind,
    severity: deriveSeverity(input.severity),
    title: input.title.slice(0, 200),
    body: input.body?.slice(0, 1000) || null,
    link: input.link || null,
    refType: input.refType || null,
    refId: input.refId != null ? String(input.refId) : null,
  };
  const notif = await prisma.notification.create({ data });

  emitEvent({
    type: 'notification',
    userId,
    severity: data.severity,
    title: data.title,
    body: data.body || undefined,
    link: data.link || undefined,
  });

  if (shouldEmail(input) && emailConfigured()) {
    try {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (user?.emailNotifications && user.email) {
        const P = EMAIL_PALETTE;
        const link = input.link ? `${process.env.APP_BASE_URL || ''}${input.link}` : '';
        const bodyHtml = `
          ${input.body ? `<div>${escape(input.body)}</div>` : ''}
          ${link ? `<div style="margin-top:22px"><a href="${escape(link)}" style="display:inline-block;padding:11px 20px;background:${P.accent};color:${P.surfacePanel};text-decoration:none;border-radius:6px;font-weight:600;font-size:13px">Mở trên Lucky CRM</a></div>` : ''}`;
        const html = emailShell({
          eyebrow: 'Lucky CRM · Thông báo',
          heading: escape(input.title),
          bodyHtml,
        });
        const res = await sendEmail({ to: user.email, subject: `[Lucky CRM] ${input.title}`, html });
        if (res.ok) await prisma.notification.update({ where: { id: notif.id }, data: { emailSent: true } });
      }
    } catch (err) {
      log.warn('email send threw', err);
    }
  }
  return notif;
}

export async function notifyAdmins(input: NotifyInput) {
  const admins = await prisma.user.findMany({ where: { status: 'ACTIVE', role: 'FOUNDER' }, select: { id: true } });
  await Promise.allSettled(admins.map((u) => notifyUser(u.id, input)));
}

export async function notifyAlertCreated(alert: { id: number; type: string; severity: string; title: string; message: string | null; relatedCid: string | null }) {
  const severity = mapAlertSeverity(alert.severity);
  const candidates = new Set<number>();

  if (alert.relatedCid) {
    // IA/N0 (2026-08-12): Project owner candidate removed with the Project model.
    // Only the CID's assigned employee is now consulted; if empty, escalates to
    // admins via the fallback below.
    const account = await prisma.googleAdsAccount.findUnique({
      where: { cid: alert.relatedCid },
      include: { assignedEmployee: { include: { user: { select: { id: true } } } } },
    });
    if (account?.assignedEmployee?.user?.id) candidates.add(account.assignedEmployee.user.id);
  }

  if (severity === 'URGENT' || candidates.size === 0) {
    const admins = await prisma.user.findMany({ where: { status: 'ACTIVE', role: 'FOUNDER' }, select: { id: true } });
    admins.forEach((a) => candidates.add(a.id));
  }

  const link = alert.relatedCid ? `/accounts/${alert.relatedCid}` : '/alerts';
  const input: NotifyInput = {
    kind: 'ALERT',
    severity,
    title: alert.title,
    body: alert.message || alert.type,
    link,
    refType: 'alert',
    refId: alert.id,
  };

  await Promise.allSettled([...candidates].map(async (uid) => {
    const notif = await notifyUser(uid, input);
    if (shouldEmail(input) && emailConfigured()) {
      const user = await prisma.user.findUnique({ where: { id: uid }, select: { email: true, emailNotifications: true } });
      if (user?.emailNotifications && user.email) {
        const { html, text } = buildAlertEmail(alert);
        const subj = `[${alert.severity}] ${alert.title}`;
        const res = await sendEmail({ to: user.email, subject: subj, html, text });
        if (res.ok) await prisma.notification.update({ where: { id: notif.id }, data: { emailSent: true } }).catch(() => {});
      }
    }
  }));
}

function mapAlertSeverity(s: string): Severity {
  if (s === 'CRITICAL') return 'URGENT';
  if (s === 'HIGH') return 'ACTION';
  if (s === 'MEDIUM') return 'WATCH';
  return 'INFO';
}

function escape(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
}

export async function unreadCount(userId: number): Promise<number> {
  return prisma.notification.count({ where: { userId, isRead: false } });
}
