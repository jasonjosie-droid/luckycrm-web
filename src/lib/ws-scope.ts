// P-B.1 (2026-08-02): request-level activation of the db.ts workspace-scope extension.
// Wrap a handler's data-fetching in withWorkspaceScope(session, fn) → every Tier-A
// read inside fn is auto-scoped to the caller's active workspace.
//
//   active workspace  → runWithWorkspace(wsId).
//   no active ws      → runWithWorkspace(-1) = block-all Tier-A (fail-safe, matches
//                       the block-all sentinel in lib/access.ts).

import type { Session } from './auth';
import { resolveEffectiveWorkspaceId } from './effective-workspace-lookup';
import { runWithWorkspace } from './ws-context';

// HF-WS-SOURCE (D109·D110 · 2026-08-17) + D464 (Block 2a · cross-tenant removal):
// 3 cửa dưới đây tiêu thụ workspace hiệu dụng qua nguồn DUY NHẤT
// `resolveEffectiveWorkspaceId` — nay áp cho CẢ elevated (isElevated): không còn
// nhánh SYSTEM chạy cross-workspace (runAsSystem) hay fallback system-root. Phiên
// KHÔNG có workspace hiệu dụng ⇒ block-all khi ĐỌC, THROW khi GHI.

export async function withWorkspaceScope<T>(session: Session, fn: () => Promise<T>): Promise<T> {
  const { wsId } = await resolveEffectiveWorkspaceId(session);
  return runWithWorkspace(wsId ?? -1, fn);
}

// P-B.3: workspace to tag a NEW tenant-owned row with (CREATE-only ownership).
// D464 (Block 2a) + tech-scope #1: a write with NO resolved workspace THROWS —
// never silently files into system-root or a default. Fail LOUD. Never trust a
// client-supplied workspaceId.
export async function writeWorkspaceId(session: Session): Promise<number> {
  const { wsId } = await resolveEffectiveWorkspaceId(session);
  if (wsId == null) {
    throw new Error(
      'writeWorkspaceId: no active workspace resolved for this session — refusing to write a tenant-owned row without a workspace (D464)',
    );
  }
  return wsId;
}

// P-B.3 fix: EXPLICIT workspace filter value for repos / where-clauses. Reliable —
// does not depend on the ALS extension propagating (which can fail across Next.js
// prod bundles). D464 (Block 2a): the `undefined` = SYSTEM all-workspaces return is
// GONE — every session resolves to a concrete number: a real wsId (scope to that
// workspace) or -1 (no active workspace = blocks all rows, fail-safe). Callers must
// NOT test for `undefined` any more (that branch was the cross-tenant all-tenant path).
export async function scopeWorkspaceId(session: Session): Promise<number> {
  const { wsId } = await resolveEffectiveWorkspaceId(session);
  return wsId ?? -1;
}
