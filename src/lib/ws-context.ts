// P-A (2026-08-02): AsyncLocalStorage workspace scope for the Prisma extension.
//
// This is the single seam that lets db.ts auto-inject `workspaceId` into Tier-A
// reads, so we don't rely on remembering visibleAccountsFilter at 344 query sites
// (which already leaked once — see [[workspace-golive-patterns]] §6.5).
//
// SAFETY MODEL (fail-safe against BOTH leak and breakage):
//   - No scope set (default)  → passthrough. Behaviour identical to pre-P-A.
//   - runAsSystem()           → bypass (cross-workspace) for cron/sync/seed/MASTERMIND.
//   - runWithWorkspace(id)    → scope every Tier-A read to workspace `id`.
//
// P-A ships this inert (nothing calls runWithWorkspace yet → passthrough everywhere).
// P-B activates it by wrapping request handlers + adding workspaceId to more models.

import { AsyncLocalStorage } from 'node:async_hooks';

export type WsScope = {
  workspaceId: number | null; // active workspace to scope reads to (null when bypass)
  bypass: boolean;            // true = system/MASTERMIND, no scoping
};

const als = new AsyncLocalStorage<WsScope>();

export function getWsScope(): WsScope | undefined {
  return als.getStore();
}

// Scope all Tier-A reads inside `fn` to a single workspace.
export function runWithWorkspace<T>(workspaceId: number, fn: () => T): T {
  return als.run({ workspaceId, bypass: false }, fn);
}

// Explicit cross-workspace access (cron jobs, LPP ingestion, seeds, MASTERMIND).
export function runAsSystem<T>(fn: () => T): T {
  return als.run({ workspaceId: null, bypass: true }, fn);
}
