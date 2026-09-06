// K-ADS-SCANNER-UX-EXTRACT · D358 · C5 workspace singleton store.
//
// Extract All allowed at most 1 concurrent job per workspace (C5 concurrency gate).
// In-memory Map keyed by workspaceId; entries carry userId (started-by), startedAt,
// and an AbortController that /api/ads-scanner/extract-status DELETE + tab-close signal
// can wire to.
//
// Single-instance assumption: LKCRM prod runs one Next server (K5b-baseline). For future
// multi-instance, swap this file for a Redis-backed store — public surface (activeJob,
// startJob, endJob) stays stable.
//
// NOT persisted across restarts — a crashed server clears all in-flight jobs; user must
// re-launch. Documented in C5 mitigation.

export type ActiveJob = {
  workspaceId: number;
  userId: number;
  startedAt: Date;
  ac: AbortController;
  model: string;
  total: number;
  done: number;
  ok: number;
  error: number;
  unextractable: number;
  costUsd: number;
};

const STORE: Map<number, ActiveJob> = new Map();

export function activeExtractJob(workspaceId: number): ActiveJob | null {
  return STORE.get(workspaceId) ?? null;
}

export function startExtractJob(input: {
  workspaceId: number;
  userId: number;
  model: string;
  total: number;
}): { job: ActiveJob; conflict: false } | { conflict: true; existing: ActiveJob } {
  const existing = STORE.get(input.workspaceId);
  if (existing) return { conflict: true, existing };
  const job: ActiveJob = {
    workspaceId: input.workspaceId,
    userId: input.userId,
    startedAt: new Date(),
    ac: new AbortController(),
    model: input.model,
    total: input.total,
    done: 0,
    ok: 0,
    error: 0,
    unextractable: 0,
    costUsd: 0,
  };
  STORE.set(input.workspaceId, job);
  return { job, conflict: false };
}

export function endExtractJob(workspaceId: number): void {
  const job = STORE.get(workspaceId);
  if (job) job.ac.abort();
  STORE.delete(workspaceId);
}

export function bumpExtractJob(workspaceId: number, delta: Partial<Pick<ActiveJob, 'done' | 'ok' | 'error' | 'unextractable' | 'costUsd'>>): void {
  const job = STORE.get(workspaceId);
  if (!job) return;
  if (typeof delta.done === 'number') job.done += delta.done;
  if (typeof delta.ok === 'number') job.ok += delta.ok;
  if (typeof delta.error === 'number') job.error += delta.error;
  if (typeof delta.unextractable === 'number') job.unextractable += delta.unextractable;
  if (typeof delta.costUsd === 'number') job.costUsd += delta.costUsd;
}
