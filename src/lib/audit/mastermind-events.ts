// Dashboard v1 Phase B · SYSTEM-elevated event audit (patch P8).
// Records viewmode switches (all/mine/pool) so a hijacked SYSTEM cookie
// leaves a forensic trail + fires a private Telegram alert on the SECURITY
// channel (same pattern as [[project_access_tripwire_shipped]] P-E).
//
// Naming uses the P-F 2026-08-03 obfuscation vocab (system, not mastermind)
// for source-code readability; PLAN/memory still call this "mastermind"
// externally — the export name preserves that link.

import type { Session } from '../auth';
import { audit } from '../audit';
import { dispatchSecurityAlert } from '../access-alert';
import type { ViewMode } from '../view-mode';

const ACTION_VIEWMODE_SWITCH = 'system.viewmode.switch';

function escapeHtml(s: string): string {
  return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] || c));
}

export async function logViewModeSwitch(
  session: Session,
  from: ViewMode,
  to: ViewMode,
  ip?: string | null,
): Promise<void> {
  if (from === to) return; // no-op: cookie set to same value, don't spam audit

  await audit(session, {
    action: ACTION_VIEWMODE_SWITCH,
    target: 'view-mode',
    targetId: to,
    meta: { from, to, isSystem: !!session.isSystem },
    ip: ip ?? null,
  });

  const text = [
    '🔀 <b>System viewmode switch</b>',
    `User: ${escapeHtml(session.email)} (id ${session.sub})`,
    `From → To: <code>${escapeHtml(from)}</code> → <code>${escapeHtml(to)}</code>`,
    `At: ${new Date().toISOString()}`,
  ].join('\n');
  await dispatchSecurityAlert(text).catch(() => {
    /* SECURITY channel unreachable — audit log is the durable record */
  });
}
