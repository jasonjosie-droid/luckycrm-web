'use client';

// K4b · D115c · gập/mở NHỚ trạng thái theo (userId, workspaceId).
//
// Gập xong tải lại mà mất là TỆ HƠN không gập (Jason 17/08). Khoá localStorage
// phải gồm cả userId và workspaceId — hai người ngồi chung máy hoặc chuyển
// workspace không được tràn trạng thái sang nhau.
//
// Mặc định lần đầu: các tầng có `defaultCollapsed=false` mở, còn lại thu.
// Nút Mở tất cả / Thu tất cả cưỡng chế toàn bộ.

import { useCallback, useEffect, useState } from 'react';

export type TierId = string;

export type TierDef = {
  id: TierId;
  label: string;
  /** Không cho phép gập (VD Tầng 0 KPI luôn hiện · D115) */
  pinned?: boolean;
  /** Mặc định LẦN ĐẦU — nếu localStorage chưa có state */
  defaultCollapsed?: boolean;
};

const KEY_PREFIX = 'k4b.fund.collapsed';

function storageKey(userId: number | null | undefined, workspaceId: number | null | undefined): string {
  const u = userId == null ? 'anon' : String(userId);
  const w = workspaceId == null ? 'noWs' : String(workspaceId);
  return `${KEY_PREFIX}.u${u}.w${w}`;
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function useCollapsedTiers(
  tiers: TierDef[],
  userId: number | null | undefined,
  workspaceId: number | null | undefined,
) {
  const initial = useCallback((): Record<TierId, boolean> => {
    const seed: Record<TierId, boolean> = {};
    for (const t of tiers) seed[t.id] = t.pinned ? false : Boolean(t.defaultCollapsed);
    if (!isBrowser()) return seed;
    try {
      const raw = window.localStorage.getItem(storageKey(userId, workspaceId));
      if (!raw) return seed;
      const stored = JSON.parse(raw) as Record<string, boolean>;
      for (const t of tiers) {
        if (t.pinned) { seed[t.id] = false; continue; }
        if (typeof stored[t.id] === 'boolean') seed[t.id] = stored[t.id];
      }
    } catch { /* corrupt storage — dùng seed mặc định */ }
    return seed;
  }, [tiers, userId, workspaceId]);

  const [collapsed, setCollapsed] = useState<Record<TierId, boolean>>(initial);

  // Đồng bộ khi đổi user/workspace.
  useEffect(() => {
    setCollapsed(initial());
  }, [initial]);

  const persist = useCallback((next: Record<TierId, boolean>) => {
    if (!isBrowser()) return;
    try {
      window.localStorage.setItem(storageKey(userId, workspaceId), JSON.stringify(next));
    } catch { /* quota / private mode — bỏ qua */ }
  }, [userId, workspaceId]);

  const toggle = useCallback((id: TierId) => {
    setCollapsed((prev) => {
      const tier = tiers.find((t) => t.id === id);
      if (tier?.pinned) return prev;
      const next = { ...prev, [id]: !prev[id] };
      persist(next);
      return next;
    });
  }, [tiers, persist]);

  const collapseAll = useCallback(() => {
    setCollapsed(() => {
      const next: Record<TierId, boolean> = {};
      for (const t of tiers) next[t.id] = !t.pinned;
      persist(next);
      return next;
    });
  }, [tiers, persist]);

  const expandAll = useCallback(() => {
    setCollapsed(() => {
      const next: Record<TierId, boolean> = {};
      for (const t of tiers) next[t.id] = false;
      persist(next);
      return next;
    });
  }, [tiers, persist]);

  return { collapsed, toggle, collapseAll, expandAll };
}
