// K-ADS-SCANNER-UX-EXTRACT · D361 · K7 anchor — Alert insertion helper for AI key request.
//
// Alert schema (prisma:713-737) has no `workspaceId` column → embed workspaceId + requestId +
// requesterId + provider in `meta` JSON (MASTER Ⓜ note: LEADER inbox filter is
// `WHERE meta->>'workspaceId' = $ws` to keep cross-workspace clean).
//
// New Alert.type: 'ai_key_request'. relatedCid / relatedCampaignId left null (not applicable).

import { prisma } from '@/lib/db';

export type AiKeyRequestAlertInput = {
  requestId: number;
  requesterId: number;
  requesterName: string;
  workspaceId: number;
  provider: string;
};

export async function fireAiKeyRequestAlert(input: AiKeyRequestAlertInput): Promise<void> {
  const meta = JSON.stringify({
    requestId: input.requestId,
    requesterId: input.requesterId,
    workspaceId: input.workspaceId,
    provider: input.provider,
  });
  try {
    await prisma.alert.create({
      data: {
        type: 'ai_key_request',
        severity: 'MEDIUM',
        title: `Yêu cầu cấp key ${input.provider}`,
        message: `${input.requesterName} yêu cầu cấp key ${input.provider}.`,
        status: 'OPEN',
        meta,
        ctaLabel: 'Xem yêu cầu',
        ctaUrl: '/settings/ai-keys?tab=requests',
      },
    });
  } catch {
    // best-effort; alert failure must not block the underlying request insertion.
  }
}

export async function resolveAiKeyRequestAlert(requestId: number, resolvedBy: string): Promise<void> {
  try {
    await prisma.alert.updateMany({
      where: {
        type: 'ai_key_request',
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
