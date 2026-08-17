import { log } from './logger';

const FROM = process.env.RESEND_FROM || 'Lucky CRM <onboarding@resend.dev>';
const BASE = process.env.APP_BASE_URL || 'http://localhost:3000';

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export type SendArgs = { to: string | string[]; subject: string; html: string; text?: string; replyTo?: string };

export async function sendEmail(args: SendArgs): Promise<{ ok: boolean; id?: string; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, error: 'no-resend-key' };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        from: FROM,
        to: Array.isArray(args.to) ? args.to : [args.to],
        subject: args.subject,
        html: args.html,
        text: args.text,
        reply_to: args.replyTo,
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      log.warn('resend email failed', res.status, body.slice(0, 200));
      return { ok: false, error: `resend-${res.status}` };
    }
    const json = await res.json();
    return { ok: true, id: json?.id };
  } catch (err) {
    return { ok: false, error: String((err as Error).message) };
  }
}

export function buildAlertEmail(alert: { type: string; severity: string; title: string; message?: string | null; relatedCid?: string | null }) {
  const sevColor = alert.severity === 'CRITICAL' ? '#dc2626' : alert.severity === 'HIGH' ? '#dc2626' : alert.severity === 'MEDIUM' ? '#111111' : '#6b7280';
  const link = alert.relatedCid ? `${BASE}/accounts/${alert.relatedCid}` : `${BASE}/alerts`;
  const html = `
<!doctype html>
<html><body style="font-family: -apple-system, Segoe UI, Roboto, sans-serif; background: #f7f7f8; padding: 24px; margin: 0;">
  <div style="max-width: 560px; margin: 0 auto; background: #fff; border: 1px solid #e4e4e7; border-radius: 10px; padding: 24px;">
    <div style="font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.3px;">Lucky CRM · Alert</div>
    <div style="font-size: 20px; font-weight: 700; margin-top: 8px;">${escape(alert.title)}</div>
    <div style="display: inline-block; padding: 4px 10px; border-radius: 999px; background: ${sevColor}1a; color: ${sevColor}; font-size: 12px; font-weight: 600; margin-top: 12px;">${escape(alert.severity)}</div>
    <div style="font-size: 13px; color: #6b7280; margin-top: 12px;">${escape(alert.type)}${alert.relatedCid ? ` · <span style="font-family: ui-monospace, monospace;">${escape(alert.relatedCid)}</span>` : ''}</div>
    ${alert.message ? `<div style="margin-top: 16px; font-size: 14px; color: #111; line-height: 1.5;">${escape(alert.message).replace(/\n/g, '<br/>')}</div>` : ''}
    <a href="${link}" style="display: inline-block; margin-top: 20px; padding: 10px 18px; background: #111; color: #fff; text-decoration: none; border-radius: 6px; font-weight: 500; font-size: 13px;">Mở trên Lucky CRM →</a>
    <div style="font-size: 11px; color: #9ca3af; margin-top: 24px; padding-top: 16px; border-top: 1px solid #e4e4e7;">Bạn nhận được email này vì đã bật notification trong Lucky CRM. Tắt qua <a href="${BASE}/notifications" style="color: #6b7280;">Notification settings</a>.</div>
  </div>
</body></html>`.trim();
  const text = `[${alert.severity}] ${alert.title}\n\n${alert.type}${alert.relatedCid ? ' · ' + alert.relatedCid : ''}\n\n${alert.message || ''}\n\nMở: ${link}`;
  return { html, text };
}

function escape(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
}

// K13 · V5 (D120) — mẫu email lời mời. Đặt CẠNH buildOtpEmail (RULE-3: dùng chung
// `sendEmail` sẵn có, KHÔNG dựng lớp gửi mail thứ hai).
export function buildInviteEmail(args: {
  url: string;
  invitedRole: string;
  workspaceName: string | null; // null ⇒ chế độ 2 "tự mở nhóm riêng" (D121c)
  ttlDays?: number;
}) {
  const { url, invitedRole, workspaceName, ttlDays = 14 } = args;
  const ctx = workspaceName
    ? `Bạn được mời vào workspace <strong>${escape(workspaceName)}</strong> với vai <strong>${escape(invitedRole)}</strong>.`
    : `Bạn được mời làm <strong>${escape(invitedRole)}</strong> — sau khi nhận lời mời, bạn sẽ tự tạo workspace của riêng mình.`;
  const html = `
<!doctype html>
<html><body style="font-family: -apple-system, Segoe UI, Roboto, sans-serif; background: #f7f7f8; padding: 24px; margin: 0;">
  <div style="max-width: 480px; margin: 0 auto; background: #fff; border: 1px solid #e4e4e7; border-radius: 10px; padding: 28px;">
    <div style="font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.3px;">Lucky CRM · Lời mời</div>
    <div style="font-size: 20px; font-weight: 700; margin-top: 8px; color: #111;">Bạn có lời mời tham gia</div>
    <div style="font-size: 13px; color: #374151; margin-top: 12px; line-height: 1.5;">${ctx}</div>
    <a href="${escape(url)}" style="display: inline-block; margin-top: 20px; padding: 12px 22px; background: #111; color: #fff; text-decoration: none; border-radius: 6px; font-weight: 500; font-size: 14px;">Nhận lời mời →</a>
    <div style="font-size: 12px; color: #6b7280; margin-top: 16px; word-break: break-all;">Hoặc mở link: <span style="font-family: ui-monospace, SFMono-Regular, monospace;">${escape(url)}</span></div>
    <div style="font-size: 12px; color: #9ca3af; margin-top: 24px; padding-top: 16px; border-top: 1px solid #e4e4e7;">Link mời hết hạn sau ${ttlDays} ngày và chỉ dùng được một lần. Nếu không đúng bạn, hãy bỏ qua email này.</div>
  </div>
</body></html>`.trim();
  const wsLine = workspaceName ? `Workspace: ${workspaceName}\n` : 'Chế độ: tự mở workspace riêng\n';
  const text = `Lucky CRM · Lời mời\n\n${wsLine}Vai: ${invitedRole}\n\nNhận lời mời: ${url}\n\nHết hạn sau ${ttlDays} ngày, dùng một lần.`;
  const subject = workspaceName
    ? `Lời mời vào ${workspaceName} — Lucky CRM`
    : `Lời mời tham gia Lucky CRM`;
  return { html, text, subject };
}

export function buildOtpEmail(args: { otp: string; purpose?: 'signup' | 'reset'; ttlMinutes?: number }) {
  const { otp, purpose = 'signup', ttlMinutes = 10 } = args;
  const heading = purpose === 'signup' ? 'Xác thực đăng ký Lucky CRM' : 'Đặt lại mật khẩu Lucky CRM';
  const html = `
<!doctype html>
<html><body style="font-family: -apple-system, Segoe UI, Roboto, sans-serif; background: #f7f7f8; padding: 24px; margin: 0;">
  <div style="max-width: 480px; margin: 0 auto; background: #fff; border: 1px solid #e4e4e7; border-radius: 10px; padding: 28px;">
    <div style="font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.3px;">Lucky CRM</div>
    <div style="font-size: 20px; font-weight: 700; margin-top: 8px; color: #111;">${escape(heading)}</div>
    <div style="font-size: 13px; color: #6b7280; margin-top: 12px;">Nhập mã 6 chữ số dưới đây để tiếp tục. Mã hết hạn sau ${ttlMinutes} phút.</div>
    <div style="margin: 24px 0; padding: 20px; background: #f4f4f5; border-radius: 8px; text-align: center;">
      <div style="font-family: ui-monospace, SFMono-Regular, monospace; font-size: 32px; letter-spacing: 8px; font-weight: 700; color: #111;">${escape(otp)}</div>
    </div>
    <div style="font-size: 12px; color: #9ca3af; margin-top: 24px; padding-top: 16px; border-top: 1px solid #e4e4e7;">Nếu bạn không yêu cầu mã này, có thể bỏ qua email. Đừng chia sẻ mã với ai khác.</div>
  </div>
</body></html>`.trim();
  const text = `Lucky CRM · ${heading}\n\nMã xác thực: ${otp}\nHết hạn sau ${ttlMinutes} phút.`;
  return { html, text, subject: heading };
}
