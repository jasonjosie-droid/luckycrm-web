// K-TRAFFIC-V2-γ · D275 (2 cửa) + D387 (sole enrichment component) + D148 THỪA KẾ.
// Server-only. Resolve workspace enrichment key via β resolveEnrichmentKey.
// Passes ONLY safe payload to <DomainEnrichmentPanel /> client — never raw key.
//
// K-TRAFFIC-V2-HF-γ-04 (12/09): compact mode reads AffiliateOffer stored fields
// (γ Apply write-back) and hands panel.client an initialEnrichment prop — panel
// mounts ready + refuses auto-fetch to save provider credits.
import 'server-only';

import type { ReactElement } from 'react';
import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { resolveEnrichmentKey, MissingEnrichmentKeyError } from '@/lib/enrichment/key-resolver';
import { mapOfferToEnrichmentRow } from '@/lib/enrichment/offer-enrichment-mapper';
import type { EnrichmentProviderId } from '@/lib/enrich/providers.mjs';
import type { EnrichmentRow } from './columns';
import { DomainEnrichmentPanel } from './panel.client';

export type EnrichmentMode = 'traffic-full' | 'profile-compact-2-cards';

export interface DomainEnrichmentPanelServerProps {
  domain: string;
  mode: EnrichmentMode;
  writeBack?: {
    offerId: string | number;
    applyToNullOnly: true;
  };
  batchId?: string;
  viewAllHref?: string;
}

export async function DomainEnrichmentPanelServer(
  props: DomainEnrichmentPanelServerProps,
): Promise<ReactElement> {
  const { domain, mode, writeBack, batchId, viewAllHref } = props;

  const session = await getSession();
  if (!session) {
    return (
      <div className="rounded-lg border border-decorative p-4 text-sm text-secondary">
        Cần đăng nhập để xem enrichment.
      </div>
    );
  }

  const normalizedDomain = (domain ?? '').toString().trim().toLowerCase();
  if (!normalizedDomain) {
    return (
      <div className="rounded-lg border border-decorative p-4 text-sm text-secondary">
        Chưa có landing domain — thêm URL để chạy enrichment.
      </div>
    );
  }

  const providerId: EnrichmentProviderId = 'sitedata-goany';
  let hasActiveKey = false;
  let keyLast4: string | undefined;
  let source: 'personal' | 'delegated' | undefined;
  let keyError: 'no-key' | null = null;

  try {
    const resolution = await resolveEnrichmentKey(
      { userId: session.sub, role: session.role },
      providerId,
    );
    hasActiveKey = true;
    source = resolution.source;
    const key = resolution.key ?? '';
    keyLast4 = key.length >= 4 ? key.slice(-4) : undefined;
  } catch (err) {
    if (err instanceof MissingEnrichmentKeyError) {
      keyError = 'no-key';
    } else {
      throw err;
    }
  }

  if (keyError === 'no-key') {
    return (
      <div className="rounded-lg border border-decorative p-4 text-sm">
        <div className="mb-2 font-medium">Workspace chưa có enrichment key</div>
        <Link
          href="/settings/enrichment-providers"
          className="inline-flex items-center gap-1 text-link hover:underline"
        >
          Yêu cầu key →
        </Link>
      </div>
    );
  }

  // γ-04 · compact mode + offerId ⇒ hydrate initialEnrichment from stored fields.
  let initialEnrichment: EnrichmentRow | undefined;
  if (mode === 'profile-compact-2-cards' && writeBack?.offerId != null) {
    const offerIdNum = typeof writeBack.offerId === 'number'
      ? writeBack.offerId
      : Number(writeBack.offerId);
    if (Number.isFinite(offerIdNum)) {
      const offer = await prisma.affiliateOffer.findUnique({
        where: { id: offerIdNum },
        select: {
          trafficMonthly: true,
          affiliateNetwork: true,
          payoutTerms: true,
          commissionPct: true,
          minPay: true,
          payoutModel: true,
        },
      });
      if (offer) {
        initialEnrichment = mapOfferToEnrichmentRow(normalizedDomain, offer);
      }
    }
  }

  return (
    <DomainEnrichmentPanel
      domain={normalizedDomain}
      mode={mode}
      initialProviderId={providerId}
      hasActiveKey={hasActiveKey}
      keyLast4={keyLast4}
      keySource={source}
      writeBack={writeBack}
      batchId={batchId}
      viewAllHref={viewAllHref}
      initialEnrichment={initialEnrichment}
    />
  );
}
