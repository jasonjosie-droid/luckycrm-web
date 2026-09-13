// K-AFFPROFILE-MODEL M2 · 2026-09-13 · Master 2 · D403 · D411 · D412
// Select-only picker of AffiliateProfile the current person owns/manages.
// Wraps <PickerPanel<T>> (D148 THỪA KẾ · same shell as OfferPicker).
// Source: GET /api/affiliate-profiles?forPicker=1 (server enforces D411 scope).
// Rendered chip carries owner name beside profileCode per D413.
//
// D412 GUARD: picker NEVER creates — a Create button in the empty state redirects
// to /affiliate-profiles/new (the sole create surface).

'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import { PickerPanel } from '@/components/pickers/PickerPanel';

type ProfileItem = {
  id: number;
  profileCode: string;
  fullName: string;
  status: 'ACTIVE' | 'ARCHIVED';
  owner: { id: number; name: string; email: string };
};

export type AffiliateProfilePickerProps = {
  onSelect: (items: ProfileItem[]) => void;
  applyLabel?: (count: number) => string;
};

export function AffiliateProfilePicker({ onSelect, applyLabel }: AffiliateProfilePickerProps) {
  const fetchFn = useCallback(async ({ query, signal }: { query: string; signal: AbortSignal }) => {
    const p = new URLSearchParams({ forPicker: '1' });
    if (query) p.set('q', query);
    const res = await fetch(`/api/affiliate-profiles?${p}`, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json() as { ok: boolean; items?: ProfileItem[] };
    if (!data.ok) throw new Error('server rejected');
    // Filter out ARCHIVED profiles — picker only surfaces ACTIVE (edit surface
    // /affiliate-profiles/[id] handles archived visibility).
    const active = (data.items ?? []).filter((p) => p.status === 'ACTIVE');
    return { items: active, total: active.length };
  }, []);

  return (
    <PickerPanel<ProfileItem>
      title="Chọn Affiliate Profile"
      searchPlaceholder="Tìm profile / owner..."
      fetchFn={fetchFn}
      keyOf={(p) => String(p.id)}
      renderRow={(p) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 12, fontWeight: 500 }}>
            <span className="font-mono">{p.profileCode}</span>
            <span style={{ color: 'var(--text-secondary)' }}> · {p.fullName}</span>
          </span>
          <span className="font-mono text-xs" style={{ color: 'var(--text-secondary)' }}>
            owner: {p.owner.name}
          </span>
        </div>
      )}
      onApply={onSelect}
      applyLabel={applyLabel ?? ((n) => `+ Thêm ${n} profile`)}
      emptyState={
        <div>
          <span>Bạn chưa có Affiliate Profile nào (visibility follows D179 · D411). </span>
          <Link href="/affiliate-profiles/new" style={{ textDecoration: 'underline' }}>
            + Tạo profile mới
          </Link>
        </div>
      }
    />
  );
}
