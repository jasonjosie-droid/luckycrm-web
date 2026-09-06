// K-ADS-SCANNER-UX-EXTRACT · CP-5 · SpyHubPicker (mode=advertiser).
//
// Interim workspace filter via ?workspaceScope=1 (Q88 A · soft addedBy IN currentWs.users).
// Source filter [Tất cả · ads_scanner · manual · extension] (M34).
// Appends advertiserId per line. M18 paste validator on advertiser mode is caller
// responsibility (ScanForm) — this picker returns raw AR ids.

'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { PickerPanel } from '@/components/pickers/PickerPanel';

type SpyAdvertiserItem = {
  id: string;
  advertiserId: string;
  advertiserName: string;
  country: string | null;
  source: string;
};

export type SpyHubPickerProps = {
  onAppend: (lines: string[]) => void;
};

export function SpyHubPicker({ onAppend }: SpyHubPickerProps) {
  const [source, setSource] = useState<string>('all');

  const fetchFn = useCallback(async ({ query, source: activeSource, signal }: { query: string; source?: string; signal: AbortSignal }) => {
    const p = new URLSearchParams();
    if (query) p.set('q', query);
    if (activeSource && activeSource !== 'all') p.set('source', activeSource);
    p.set('workspaceScope', '1'); // Q88 A interim
    p.set('limit', '500');
    const res = await fetch(`/api/spy-hub/advertisers?${p}`, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json() as { ok?: boolean; items?: SpyAdvertiserItem[]; total?: number };
    if (!data.ok) throw new Error('server rejected');
    return { items: data.items ?? [], total: data.total };
  }, []);

  return (
    <PickerPanel<SpyAdvertiserItem>
      title="Chọn từ SpyHub library"
      searchPlaceholder="Tìm advertiser..."
      fetchFn={fetchFn}
      keyOf={(a) => a.id}
      renderRow={(a) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 12, fontWeight: 500 }}>{a.advertiserName}{a.country ? ` (${a.country})` : ''}</span>
          <span style={{ fontSize: 10, color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
            {a.advertiserId} · {a.source}
          </span>
        </div>
      )}
      sourceFilter={{
        values: [
          { v: 'all', l: 'Tất cả' },
          { v: 'ads_scanner', l: 'ads_scanner' },
          { v: 'manual', l: 'manual' },
          { v: 'extension', l: 'extension' },
        ],
        active: source,
        onChange: setSource,
      }}
      onApply={(items) => onAppend(items.map((a) => a.advertiserId))}
      emptyState={
        <span>
          Chưa có advertiser. Gửi từ Ads Scanner sau khi scan mode Domain xong.
          {' '}<Link href="/spy-hub" style={{ textDecoration: 'underline' }}>Mở SpyHub</Link>
        </span>
      }
    />
  );
}

// Line-by-line AR-id validator (M18) — exported for ScanForm advertiser-mode paste guard.
export function isValidAdvertiserId(line: string): boolean {
  return /^AR\d{16,}$/.test(line.trim());
}
