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

// D123 (17/08) — MỘT bảng màu, chép TỪ globals.css TIER 1 (M11 v2). Email không có
// biến CSS nên bắt buộc là bản chép; guard hf-email-brand.test.mjs neo hai nguồn
// (mọi hex ở đây phải thuộc tập token đọc từ globals.css) — đổi accent trong app
// mà quên đây ⇒ CI đỏ.
// K5a-TOKEN-SWEEP (30/08 · D316 clause 1): palette rev 2 = Tailwind neutral gray + atomic-tangerine
// accent + Tailwind red bad. Values remirror globals.css TIER 1 post-K5a rewrite.
export const EMAIL_PALETTE = {
  surfacePage: '#fafafa',       // --n-25
  surfacePanel: '#ffffff',      // --n-0
  surfaceSunken: 'var(--surface-raised)',     // --n-50
  border: '#d4d4d4',            // --n-200
  textPrimary: '#171717',       // --n-900
  textSecondary: '#525252',     // --n-600
  textMuted: '#737373',         // --n-500
  accent: '#5b21b6',            // --accent-700 · nút / dải mặc định / link (K-PALETTE-REV3-PURPLE D369 · was #9d3005 K5a orange · was #b0421f original)
  accentBg: '#f5f3ff',          // --accent-50  · nền pill / khối mã (D369 · was #fff0eb K5a · was #fef2eb original)
  accentBorder: '#c4b5fd',      // --accent-300 · viền pill / khối mã (D369 · was #fd9677 K5a · was #f59d6c original)
  accentOn: '#4c1d95',          // --accent-800 · chữ trên nền accent (D369 · was #7c2402 K5a · was #8a3218 original)
  bad: '#b91c1c',               // --bad-700 · dải cảnh báo
  badBg: '#fef2f2',             // --bad-50
  badBorder: '#fca5a5',         // --bad-300
  badOn: '#991b1b',             // --bad-800
} as const;

// D123 (17/08) — MỘT vỏ thư dùng chung. Sau khối này, trong toàn repo chỉ còn
// MỘT nơi biết vỏ thư trông thế nào (RULE-3). notifications.ts + reports.ts
// gọi vào, không tự dựng.
//
// Ràng buộc email HTML (Outlook Windows engine Word):
// - Không flex/grid: xếp bằng <table>
// - Không <style>, không class=: chỉ style nội tuyến
// - Không tài nguyên ngoài: không <img src="http">, không @font-face, không url(http)
export type EmailShellArgs = {
  eyebrow: string;              // "Lucky CRM · Lời mời" · in hoa
  heading: string;              // tiêu đề chính
  bodyHtml: string;             // HTML body (đã escape dữ liệu động)
  accentColor?: string;         // dải trên · mặc định accent, cảnh báo dùng bad
  footerHtml?: string;          // dòng phụ dưới wordmark (VD "Hết hạn sau 10 phút")
};

export function emailShell(args: EmailShellArgs): string {
  const P = EMAIL_PALETTE;
  const accentColor = args.accentColor || P.accent;
  const footer = args.footerHtml ? `<div style="font-size:11px;color:${P.textMuted};margin-top:6px">${args.footerHtml}</div>` : '';
  return `
<!doctype html>
<html><body style="font-family:-apple-system,Segoe UI,Roboto,'Helvetica Neue',Arial,sans-serif;background:${P.surfacePage};padding:24px;margin:0;color:${P.textPrimary}">
  <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;background:${P.surfacePanel};border:1px solid ${P.border};border-radius:10px;overflow:hidden">
    <tr><td style="height:3px;background:${accentColor};font-size:0;line-height:0">&nbsp;</td></tr>
    <tr><td style="padding:28px">
      <div style="font-size:11px;color:${P.textSecondary};text-transform:uppercase;letter-spacing:0.3px">${args.eyebrow}</div>
      <div style="font-size:20px;font-weight:700;margin-top:8px;color:${P.textPrimary};line-height:1.3">${args.heading}</div>
      <div style="margin-top:16px;font-size:14px;color:${P.textPrimary};line-height:1.55">${args.bodyHtml}</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px;border-top:1px solid ${P.border}">
        <tr><td style="padding-top:16px">
          <div style="font-size:12px;color:${P.accentOn};font-weight:700;letter-spacing:3px;text-transform:uppercase">LUCKY CRM</div>
          <div style="font-size:11px;color:${P.textMuted};margin-top:4px">Lucky CRM · aff.luckycrm.net</div>
          ${footer}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`.trim();
}

export function buildAlertEmail(alert: { type: string; severity: string; title: string; message?: string | null; relatedCid?: string | null }) {
  const P = EMAIL_PALETTE;
  const isBad = alert.severity === 'CRITICAL' || alert.severity === 'HIGH';
  const link = alert.relatedCid ? `${BASE}/accounts/${alert.relatedCid}` : `${BASE}/alerts`;
  const pillBg = isBad ? P.badBg : P.accentBg;
  const pillBorder = isBad ? P.badBorder : P.accentBorder;
  const pillFg = isBad ? P.badOn : P.accentOn;
  const bodyHtml = `
    <div style="margin-bottom:12px">
      <span style="display:inline-block;padding:3px 10px;border-radius:999px;background:${pillBg};border:1px solid ${pillBorder};color:${pillFg};font-size:12px;font-weight:700;letter-spacing:0.3px">${escape(alert.severity)}</span>
    </div>
    <div style="font-size:13px;color:${P.textSecondary}">${escape(alert.type)}${alert.relatedCid ? ` · <span style="font-family:ui-monospace,SFMono-Regular,monospace;color:${P.textPrimary}">${escape(alert.relatedCid)}</span>` : ''}</div>
    ${alert.message ? `<div style="margin-top:14px;color:${P.textPrimary}">${escape(alert.message).replace(/\n/g, '<br/>')}</div>` : ''}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px">
      <tr><td align="center">
        <a href="${escape(link)}" style="display:inline-block;padding:11px 20px;background:${P.accent};color:${P.surfacePanel};text-decoration:none;border-radius:6px;font-weight:600;font-size:13px">Mở trên Lucky CRM</a>
      </td></tr>
    </table>`;
  const html = emailShell({
    eyebrow: 'Lucky CRM · Cảnh báo',
    heading: escape(alert.title),
    bodyHtml,
    accentColor: isBad ? P.bad : P.accent,
    footerHtml: `Tắt cảnh báo qua <a href="${escape(BASE)}/notifications" style="color:${P.textSecondary};text-decoration:underline">Notification settings</a>`,
  });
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
  const P = EMAIL_PALETTE;
  const { url, invitedRole, workspaceName, ttlDays = 14 } = args;
  const heading = workspaceName ? 'Bạn có lời mời tham gia' : 'Bạn có lời mời tham gia Lucky CRM';
  const rows: string[] = [];
  if (workspaceName) {
    rows.push(`
      <tr>
        <td style="padding:8px 0;font-size:12px;color:${P.textSecondary};width:80px;vertical-align:top">Nhóm</td>
        <td style="padding:8px 0;font-size:14px;color:${P.textPrimary};font-weight:600">${escape(workspaceName)}</td>
      </tr>`);
  }
  rows.push(`
      <tr>
        <td style="padding:8px 0;font-size:12px;color:${P.textSecondary};width:80px;vertical-align:top">Vai</td>
        <td style="padding:8px 0">
          <span style="display:inline-block;padding:3px 10px;border-radius:999px;background:${P.accentBg};border:1px solid ${P.accentBorder};color:${P.accentOn};font-size:12px;font-weight:700;letter-spacing:0.3px">${escape(invitedRole)}</span>
        </td>
      </tr>`);
  const bodyHtml = `
    <div style="color:${P.textSecondary};margin-bottom:8px">${workspaceName ? 'Bạn được mời tham gia workspace dưới đây:' : 'Bạn được mời tham gia Lucky CRM — sau khi nhận lời mời, bạn sẽ tự tạo workspace của riêng mình.'}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:8px;background:${P.surfaceSunken};border:1px solid ${P.border};border-radius:8px;padding:0 14px">
      ${rows.join('')}
    </table>
    <div style="margin-top:14px;color:${P.textSecondary};font-size:13px">Bạn sẽ tự đặt mật khẩu của mình — không ai đặt hộ.</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:22px">
      <tr><td align="center">
        <a href="${escape(url)}" style="display:inline-block;padding:12px 22px;background:${P.accent};color:${P.surfacePanel};text-decoration:none;border-radius:6px;font-weight:600;font-size:14px">Nhận lời mời</a>
      </td></tr>
    </table>
    <div style="margin-top:16px;font-size:12px;color:${P.textSecondary};word-break:break-all">Hoặc mở link: <span style="font-family:ui-monospace,SFMono-Regular,monospace;color:${P.textPrimary}">${escape(url)}</span></div>`;
  const html = emailShell({
    eyebrow: 'Lucky CRM · Lời mời',
    heading,
    bodyHtml,
    footerHtml: `Link mời hết hạn sau ${ttlDays} ngày và chỉ dùng được một lần. Nếu không đúng bạn, hãy bỏ qua email này.`,
  });
  const wsLine = workspaceName ? `Workspace: ${workspaceName}\n` : 'Chế độ: tự mở workspace riêng\n';
  const text = `Lucky CRM · Lời mời\n\n${wsLine}Vai: ${invitedRole}\n\nNhận lời mời: ${url}\n\nHết hạn sau ${ttlDays} ngày, dùng một lần.`;
  const subject = workspaceName
    ? `Lời mời vào ${workspaceName} — Lucky CRM`
    : `Lời mời tham gia Lucky CRM`;
  return { html, text, subject };
}

export function buildOtpEmail(args: { otp: string; purpose?: 'signup' | 'reset'; ttlMinutes?: number }) {
  const P = EMAIL_PALETTE;
  const { otp, purpose = 'signup', ttlMinutes = 10 } = args;
  const heading = purpose === 'signup' ? 'Xác thực đăng ký Lucky CRM' : 'Đặt lại mật khẩu Lucky CRM';
  const bodyHtml = `
    <div style="color:${P.textSecondary}">Nhập mã 6 chữ số dưới đây để tiếp tục.</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 8px;background:${P.accentBg};border:1px solid ${P.accentBorder};border-radius:8px">
      <tr><td align="center" style="padding:22px 20px">
        <div style="font-family:ui-monospace,SFMono-Regular,monospace;font-size:30px;letter-spacing:9px;font-weight:700;color:${P.accentOn}">${escape(otp)}</div>
      </td></tr>
    </table>
    <div style="font-size:12px;color:${P.textMuted}">Mã hết hạn sau ${ttlMinutes} phút.</div>
    <div style="margin-top:16px;font-size:13px;color:${P.textSecondary}">Nếu bạn không yêu cầu mã này, có thể bỏ qua email. Đừng chia sẻ mã với ai khác.</div>`;
  const html = emailShell({
    eyebrow: 'Lucky CRM',
    heading: escape(heading),
    bodyHtml,
  });
  const text = `Lucky CRM · ${heading}\n\nMã xác thực: ${otp}\nHết hạn sau ${ttlMinutes} phút.`;
  return { html, text, subject: heading };
}
