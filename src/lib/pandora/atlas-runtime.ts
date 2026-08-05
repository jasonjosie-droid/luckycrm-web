// PANDORA · runtime atlas merge.
// The static Atlas (atlas.generated.json, machine-generated) is joined at request
// time with draft drift (PENDING_DRAFT / STALE_DRAFT) computed from PandoraDraft
// rows. Static atlas is never mutated; a shallow clone with `drift`/`counts.drift`
// replaced is returned. Runtime-only merge → no rebuild needed after a draft edit.

import { readAtlas } from './atlas';
import { listAllDrafts, computeDraftDrift } from './drafts';
import type { PandoraAtlas } from './types';

export async function readAtlasWithDrafts(): Promise<PandoraAtlas> {
  const base = readAtlas();
  let extra;
  try {
    const drafts = await listAllDrafts();
    extra = computeDraftDrift(drafts, base.cards);
  } catch {
    // DB unavailable at request time — return static atlas unchanged rather
    // than crashing the whole page. Ops signal will come from other health checks.
    return base;
  }
  if (extra.length === 0) return base;
  const drift = [...base.drift, ...extra];
  return {
    ...base,
    counts: { ...base.counts, drift: drift.length },
    drift,
  };
}
