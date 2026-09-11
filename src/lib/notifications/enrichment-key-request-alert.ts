// K-TRAFFIC-V2-β · D386 · Alert insertion helper for enrichment key request.
// Mirror src/lib/notifications/ai-key-request-alert.ts (D361 precedent).
//
// Alert schema (prisma:713-737) has no `workspaceId` column → embed workspaceId +
// requestId + requesterId + provider in `meta` JSON (LEADER inbox filter is
// `WHERE meta->>'workspaceId' = $ws` to keep cross-workspace clean).
//
// Master 1 correction 2026-09-12: Alert.type spelling uses underscore per
// mirror source `ai_key_request` — β mirrors as `enrichment_key_request`
// (EXECUTOR §2.2 dash spelling was Master 0 typo · mirror wins).

import { prisma } from '@/lib/db';

export type EnrichmentKeyRequestAlertInput = {
  requestId: number;
  requesterId: number;
  requesterName: string;
  workspaceId: number;
  provider: string;
};

export async function fireEnrichmentKeyRequestAlert(input: EnrichmentKeyRequestAlertInput): Promise<void> {
  const meta = JSON.stringify({
    requestId: input.requestId,
    requesterId: input.requesterId,
    workspaceId: input.workspaceId,
    provider: input.provider,
  });
  try {
    await prisma.alert.create({
      data: {
        type: 'enrichment_key_request',
        severity: 'MEDIUM',
        title: `Yêu cầu cấp enrichment key ${input.provider}`,
        message: `${input.requesterName} yêu cầu cấp enrichment key ${input.provider}.`,
        status: 'OPEN',
        meta,
        ctaLabel: 'Xem yêu cầu',
        ctaUrl: '/settings/enrichment-providers',
      },
    });
  } catch {
    // best-effort; alert failure must not block the underlying request insertion.
  }
}

export async function resolveEnrichmentKeyRequestAlert(requestId: number, resolvedBy: string): Promise<void> {
  try {
    await prisma.alert.updateMany({
      where: {
        type: 'enrichment_key_request',
        status: 'OPEN',
        meta: { contains: `"requestId":${requestId}` },
      },
      data: {
        status: 'RESOLVED',
        resolvedAt: new Date(),
        resolvedBy,
      },
    });
  } catch {
    /* best-effort */
  }
}
