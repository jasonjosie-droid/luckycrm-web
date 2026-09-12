'use client';
// K-TRAFFIC-V2-γ · TrafficAnalysisClient · thin wrapper (D148 THỪA KẾ · D387).

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { DomainEnrichmentPanel } from '@/components/enrichment/panel.client';
import { IntakePanel } from './_components/IntakePanel';

type Batch = { id: string; name: string; domains: string[] };

export default function TrafficAnalysisClient() {
  const params = useSearchParams();
  const paramDomains = (params.get('domains') ?? '').split(',').map((s) => s.trim()).filter((s) => s.length > 0);
  const activeBatchId = params.get('batch') ?? '';

  const [batches, setBatches] = useState<Batch[]>([]);
  const [singleDomain, setSingleDomain] = useState<string>('');

  useEffect(() => {
    (async () => {
      const r = await fetch('/api/traffic-batches');
      const d = await r.json();
      if (d?.ok && Array.isArray(d.items)) setBatches(d.items);
    })();
  }, []);

  const batch = batches.find((b) => b.id === activeBatchId) ?? null;
  const initialDomains = paramDomains.length ? paramDomains : (batch?.domains ?? []);

  return (
    <div className="flex flex-col gap-3 p-3">
      <IntakePanel
        initialDomains={initialDomains}
        activeBatchId={activeBatchId}
        onSingleDomain={setSingleDomain}
      />
      {singleDomain && (
        <>
          <Link
            href={`/affiliate-offers/new?domain=${encodeURIComponent(singleDomain)}`}
            className="text-xs text-link hover:underline"
          >
            → Tạo offer từ domain
          </Link>
          <DomainEnrichmentPanel
            domain={singleDomain}
            mode="traffic-full"
            initialProviderId="sitedata-goany"
            batchId={activeBatchId || undefined}
          />
        </>
      )}
    </div>
  );
}
