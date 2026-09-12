'use client';
// K-TRAFFIC-V2-γ · Wrapper thin — batch orchestration + intel cross-link ONLY.
// Enrichment 17-col table nay consumer <DomainEnrichmentPanel mode="traffic-full" />.
// Inline SSE + StatusBadge + TrendBadge moved to
// `src/components/enrichment/panel.client.tsx` (D148 THỪA KẾ · D387 sole component).

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { DomainEnrichmentPanel } from '@/components/enrichment/panel.client';

type Batch = { id: string; name: string; domains: string[]; createdAt: string; updatedAt: string };

export default function TrafficAnalysisClient() {
  const params = useSearchParams();
  const paramDomain = ((params.get('domains') ?? '').split(',')[0] ?? '').trim();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [activeBatchId, setActiveBatchId] = useState<string>('');
  const [manualDomain, setManualDomain] = useState<string>(paramDomain);

  useEffect(() => {
    (async () => {
      const r = await fetch('/api/traffic-batches');
      const d = await r.json();
      if (d?.ok && Array.isArray(d.items)) {
        setBatches(d.items);
        if (!activeBatchId && d.items.length) setActiveBatchId(d.items[0].id);
      }
    })();
  }, [activeBatchId]);

  const activeBatch = useMemo(() => batches.find((b) => b.id === activeBatchId) ?? null, [batches, activeBatchId]);
  const activeDomain = manualDomain || paramDomain || activeBatch?.domains?.[0] || '';

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className="rounded border border-decorative bg-transparent px-2 py-1 text-xs" value={activeBatchId} onChange={(e) => setActiveBatchId(e.target.value)}>
          <option value="">— chọn batch —</option>
          {batches.map((b) => (<option key={b.id} value={b.id}>{b.name}</option>))}
        </select>
        <input className="rounded border border-decorative bg-transparent px-2 py-1 text-xs" placeholder="mangadex.org" value={manualDomain} onChange={(e) => setManualDomain(e.target.value)} />
        {activeBatch && <span className="text-xs text-secondary">batch: {activeBatch.domains.length} domain</span>}
        {activeDomain && (
          <Link href={`/affiliate-offers/new?domain=${encodeURIComponent(activeDomain)}`} className="text-xs text-link hover:underline">
            → Tạo offer từ domain
          </Link>
        )}
      </div>
      {activeDomain ? (
        // γ-01: omit hasActiveKey ⇒ panel.client self-probes /api/enrichment/keys/probe.
        // Previous hardcoded `hasActiveKey` (always true) caused keyLast4 to render `????`.
        <DomainEnrichmentPanel domain={activeDomain} mode="traffic-full" initialProviderId="sitedata-goany" batchId={activeBatchId || undefined} />
      ) : (
        <div className="rounded-lg border border-decorative p-4 text-sm text-secondary">Chọn batch hoặc gõ domain để chạy enrichment.</div>
      )}
    </div>
  );
}
