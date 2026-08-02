// P-B.1 (2026-08-02): request-level activation of the db.ts workspace-scope extension.
// Wrap a handler's data-fetching in withWorkspaceScope(session, fn) → every Tier-A
// read inside fn is auto-scoped to the caller's active workspace.
//
//   SYSTEM        → runAsSystem (cross-workspace, no scoping).
//   active workspace  → runWithWorkspace(wsId).
//   no active ws      → runWithWorkspace(-1) = block-all Tier-A (fail-safe, matches
//                       the block-all sentinel in lib/access.ts).

import type { Session } from './auth';
import { getEffectiveRole } from './auth';
import { runWithWorkspace, runAsSystem } from './ws-context';
import { getSystemRootWorkspaceId } from './lpp-auth';
import { getViewMode } from './view-mode';

export async function withWorkspaceScope<T>(session: Session, fn: () => Promise<T>): Promise<T> {
  if (session.isSystem) {
    // Honor the active data lens: 'all' → cross-workspace; 'mine'/'pool' → root only.
    // ('pool' narrows to owner-less rows at the accounts filter, not here — the ALS
    // extension is workspace-level, so at this layer it behaves like 'mine'.)
    const view = await getViewMode(session);
    if (view === 'all') return runAsSystem(fn);
    return runWithWorkspace(await getSystemRootWorkspaceId(), fn);
  }
  const { wsId } = await getEffectiveRole(session);
  return runWithWorkspace(wsId ?? -1, fn);
}

// P-B.3: workspace to tag a NEW tenant-owned row with (CREATE-only ownership).
// The caller's active workspace, falling back to SYSTEM_ROOT for a system
// with no active workspace. Never trust a client-supplied workspaceId.
export async function writeWorkspaceId(session: Session): Promise<number> {
  const { wsId } = await getEffectiveRole(session);
  return wsId ?? (await getSystemRootWorkspaceId());
}

// P-B.3 fix: EXPLICIT workspace filter value for repos / where-clauses. Reliable —
// does not depend on the ALS extension propagating (which can fail across Next.js
// prod bundles). undefined = SYSTEM (no filter / all workspaces); a number =
// scope to that workspace; -1 = no active workspace (blocks all rows, fail-safe).
export async function scopeWorkspaceId(session: Session): Promise<number | undefined> {
  if (session.isSystem) {
    const view = await getViewMode(session);
    if (view === 'all') return undefined;              // all workspaces
    return await getSystemRootWorkspaceId();        // 'mine'/'pool' → root only
  }
  const { wsId } = await getEffectiveRole(session);
  return wsId ?? -1;
}
