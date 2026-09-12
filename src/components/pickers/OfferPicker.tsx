// K-TRAFFIC-V2-INTAKE-α · D396 · OfferPicker moved from
// src/app/(dash)/ads-scanner/_components/OfferPicker.tsx to nhà chung.
// Original K-ADS-SCANNER-UX-EXTRACT · CP-5 · D359 consumer.
//
// STAFF sees no scope switcher (mine forced) · LEADER+/FOUNDER see [Của tôi · N][Tất cả · K].
// Appends selected offer.landingDomain per line to textarea (dedupe Set).
// Empty state STAFF vs workspace-empty per §7.6.

'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { PickerPanel } from '@/components/pickers/PickerPanel';

type OfferItem = { id: number; offerName: string; landingDomain: string; assignedEmployeeName: string | null };
type ScopeCounts = { mine: number; all: number };

export type OfferPickerProps = {
  onAppend: (lines: string[]) => void;
};

export function OfferPicker({ onAppend }: OfferPickerProps) {
  const [scope, setScope] = useState<'mine' | 'all'>('all');
  const [allowed, setAllowed] = useState<Array<'mine' | 'all'>>(['mine', 'all']);
  const [counts, setCounts] = useState<ScopeCounts>({ mine: 0, all: 0 });

  const fetchFn = useCallback(async ({ query, scope: activeScope, signal }: { query: string; scope?: string; signal: AbortSignal }) => {
    const p = new URLSearchParams();
    if (activeScope === 'mine' || activeScope === 'all') p.set('scope', activeScope);
    const res = await fetch(`/api/affiliate-offers/domains-for-scanner?${p}`, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json() as {
      ok: boolean;
      scope?: 'mine' | 'all';
      allowed?: Array<'mine' | 'all'>;
      items?: OfferItem[];
      countsByScope?: ScopeCounts;
    };
    if (!data.ok) throw new Error('server rejected');
    if (data.allowed) setAllowed(data.allowed);
    if (data.scope) setScope(data.scope);
    if (data.countsByScope) setCounts(data.countsByScope);
    const items = data.items ?? [];
    const filtered = query
      ? items.filter((o) => (o.offerName + ' ' + o.landingDomain).toLowerCase().includes(query.toLowerCase()))
      : items;
    return { items: filtered, total: items.length };
  }, []);

  const showScopeSwitcher = allowed.includes('all') && allowed.includes('mine');

  return (
    <PickerPanel<OfferItem>
      title="Chọn từ Affiliate Offers"
      searchPlaceholder="Tìm offer / domain..."
      fetchFn={fetchFn}
      keyOf={(o) => String(o.id)}
      renderRow={(o) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 12, fontWeight: 500 }}>{o.offerName}</span>
          <span className="font-mono text-xs" style={{ color: 'var(--text-secondary)' }}>
            {o.landingDomain}
            {o.assignedEmployeeName ? ` · ${o.assignedEmployeeName}` : ''}
          </span>
        </div>
      )}
      onApply={(items) => onAppend(items.map((o) => o.landingDomain).filter(Boolean))}
      scopeSwitcher={showScopeSwitcher
        ? {
            values: [
              { v: 'mine', l: 'Của tôi', count: counts.mine },
              { v: 'all', l: 'Tất cả', count: counts.all },
            ],
            active: scope,
            onChange: (v) => setScope(v as 'mine' | 'all'),
          }
        : undefined}
      emptyState={
        <div>
          {allowed.length === 1 && allowed[0] === 'mine' ? (
            <span>Bạn chưa được giao dự án nào — liên hệ Leader. <Link href="/affiliate-offers" style={{ textDecoration: 'underline' }}>Xem danh sách</Link></span>
          ) : (
            <span>Chưa có dự án nào. <Link href="/affiliate-offers/new" style={{ textDecoration: 'underline' }}>+ Tạo dự án mới</Link></span>
          )}
        </div>
      }
    />
  );
}
