// K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D422 · D425
// RefLinkPicker — pick a RefLink by code for CID→link binding (D425 replaces
// the legacy CID→AffiliateOffer binding). Wraps <PickerPanel<T>> (D148 THỪA KẾ).
//
// Source: no dedicated door — the picker fetches participations of an offer
// via GET /api/offers/[id]/participations and flattens their refLinks.
// Alternative: a top-level scan of all visible RefLinks. This picker takes an
// `offerId` prop to keep the search scoped (the /accounts CID assign UI knows
// which offer the CID is running against because the current UI writes
// affiliateOfferId already).

'use client';

import { useCallback } from 'react';
import { PickerPanel } from '@/components/pickers/PickerPanel';

type RefLinkItem = {
  id: number;
  code: string;
  seq: number;
  currentViaCode: string | null;
  active: boolean;
  participationCode: string;
  profileCode: string;
  profileFullName: string;
};

export type RefLinkPickerProps = {
  offerId: number;
  onSelect: (item: RefLinkItem) => void;
};

export function RefLinkPicker({ offerId, onSelect }: RefLinkPickerProps) {
  const fetchFn = useCallback(async ({ query, signal }: { query: string; signal: AbortSignal }) => {
    const res = await fetch(`/api/offers/${offerId}/participations`, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json() as {
      ok: boolean;
      items?: Array<{
        code: string;
        profile: { profileCode: string; fullName: string };
        refLinks: Array<{ id: number; code: string; seq: number; currentViaCode: string | null; active: boolean }>;
      }>;
    };
    if (!data.ok) throw new Error('server rejected');
    const flat: RefLinkItem[] = [];
    for (const p of data.items ?? []) {
      for (const l of p.refLinks) {
        if (!l.active) continue; // Picker only surfaces active links.
        flat.push({
          id: l.id,
          code: l.code,
          seq: l.seq,
          currentViaCode: l.currentViaCode,
          active: l.active,
          participationCode: p.code,
          profileCode: p.profile.profileCode,
          profileFullName: p.profile.fullName,
        });
      }
    }
    const filtered = query
      ? flat.filter((l) => (l.code + ' ' + l.profileCode + ' ' + (l.currentViaCode ?? '')).toLowerCase().includes(query.toLowerCase()))
      : flat;
    return { items: filtered, total: flat.length };
  }, [offerId]);

  return (
    <PickerPanel<RefLinkItem>
      title="Chọn Ref Link cho CID"
      searchPlaceholder="Tìm mã link / ?via= / profile..."
      fetchFn={fetchFn}
      keyOf={(l) => String(l.id)}
      renderRow={(l) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 12, fontWeight: 500 }}>
            <span className="font-mono">{l.code}</span>
            {l.currentViaCode ? (
              <span style={{ color: 'var(--text-secondary)' }}>
                {' · ?via='}
                <span className="font-mono">{l.currentViaCode}</span>
              </span>
            ) : null}
          </span>
          <span className="font-mono text-xs" style={{ color: 'var(--text-secondary)' }}>
            {l.profileCode} · {l.profileFullName}
          </span>
        </div>
      )}
      onApply={(items) => {
        // CID → ONE RefLink per D425 · take the first if user selected many.
        if (items[0]) onSelect(items[0]);
      }}
      applyLabel={(n) => (n > 1 ? `Gán link đầu tiên (${n} chọn)` : '+ Gán CID vào link')}
      emptyState={
        <div>
          <span>Offer này chưa có participation với ref link nào. Thêm participation ở tab Hồ sơ trước.</span>
        </div>
      }
    />
  );
}
