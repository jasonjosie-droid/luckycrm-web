// Dashboard v1 Phase B · elevated-mode event audit (patch P8).
// Records viewmode switches (all/mine/pool) to the standard AuditLog so an
// elevated session leaves a durable audit trail.
//
// K-WHITEWASH Block 1 (D459): the private owner-only Telegram tripwire that used
// to mirror this event to a secret SECURITY channel is removed — AuditLog is the
// single audit surface.

import type { Session } from '../auth';
import { audit } from '../audit';
import type { ViewMode } from '../view-mode';

const ACTION_VIEWMODE_SWITCH = 'system.viewmode.switch';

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
    meta: { from, to, isElevated: !!session.isElevated },
    ip: ip ?? null,
  });
}
