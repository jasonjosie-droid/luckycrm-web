import { cache } from 'react';
import { cookies } from 'next/headers';
import type { Session } from './auth';

// Data lens for a system-elevated session. Lets the operator narrow what an otherwise
// cross-workspace session reads:
//   'all'  → every workspace (default; no scoping)
//   'mine' → only the root workspace's own data
//   'pool' → only the root workspace's unclaimed (owner-less) accounts
// A non-elevated session always resolves to 'all' — the lens is a no-op for it, since
// its normal per-workspace scoping already applies. The cookie is only ever honored
// when isElevated is true, so a stale/forged cookie changes nothing for a plain user.
export type ViewMode = 'all' | 'mine' | 'pool';
export const VIEW_MODE_COOKIE = 'lucky_viewmode';

export function isViewMode(v: string): v is ViewMode {
  return v === 'all' || v === 'mine' || v === 'pool';
}

// PERF-01α · V1 · React cache() dedupe trong 1 request. Layout + RSC page
// cùng gọi getViewMode ⇒ 1 lần đọc cookie.
export const getViewMode = cache(
  async (session: Pick<Session, 'isElevated'>): Promise<ViewMode> => {
    if (!session.isElevated) return 'all';
    const c = await cookies();
    const raw = c.get(VIEW_MODE_COOKIE)?.value ?? '';
    return raw === 'mine' || raw === 'pool' ? raw : 'all';
  },
);
