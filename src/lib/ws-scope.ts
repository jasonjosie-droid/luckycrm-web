// P-B.1 (2026-08-02): request-level activation of the db.ts workspace-scope extension.
// Wrap a handler's data-fetching in withWorkspaceScope(session, fn) → every Tier-A
// read inside fn is auto-scoped to the caller's active workspace.
//
//   MASTERMIND        → runAsSystem (cross-workspace, no scoping).
//   active workspace  → runWithWorkspace(wsId).
//   no active ws      → runWithWorkspace(-1) = block-all Tier-A (fail-safe, matches
//                       the block-all sentinel in lib/access.ts).

import type { Session } from './auth';
import { getEffectiveRole } from './auth';
import { runWithWorkspace, runAsSystem } from './ws-context';
import { getMastermindRootWorkspaceId } from './lpp-auth';

export async function withWorkspaceScope<T>(session: Session, fn: () => Promise<T>): Promise<T> {
  if (session.isMastermind) return runAsSystem(fn);
  const { wsId } = await getEffectiveRole(session);
  return runWithWorkspace(wsId ?? -1, fn);
}

// P-B.3: workspace to tag a NEW tenant-owned row with (CREATE-only ownership).
// The caller's active workspace, falling back to MASTERMIND_ROOT for a mastermind
// with no active workspace. Never trust a client-supplied workspaceId.
export async function writeWorkspaceId(session: Session): Promise<number> {
  const { wsId } = await getEffectiveRole(session);
  return wsId ?? (await getMastermindRootWorkspaceId());
}
