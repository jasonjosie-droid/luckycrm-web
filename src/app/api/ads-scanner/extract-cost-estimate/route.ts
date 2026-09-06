// K-ADS-SCANNER-UX-EXTRACT · CP-1 · M17 cost estimate.
// POST body: { advertiserIds?: string[], creativeIds?: string[], model, skipCache? }
// Returns eligibleCount + estimated cost + 24h workspace spent (INFORMATIONAL per Q94 chốt).

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, getEffectiveRole } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import {
  estimateCost,
  isGeminiVisionModel,
  IMG_TOKENS_ESTIMATE,
  OUTPUT_TOKENS_ESTIMATE,
} from '@/lib/ai/gemini-vision-pricing.mjs';
import type { GeminiVisionModel } from '@/lib/ai/gemini-vision-pricing.d.mts';
import { checkExtractDomainsRole } from '@/lib/access/extract-domains-gate';
import { buildEligibilityWhere } from '@/lib/ads-scanner/eligibility';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const _gate = await checkFeatureApi('metaspy.ads-scanner');
  if (_gate instanceof Response) return _gate;
  const session = await requireSession();
  const { wsId } = await getEffectiveRole(session);
  if (!wsId) return NextResponse.json({ ok: false, error: 'no-workspace' }, { status: 400 });

  const body = await req.json().catch(() => ({} as Record<string, unknown>));
  const model = String((body?.model ?? '') as string);
  if (!isGeminiVisionModel(model)) {
    return NextResponse.json({ ok: false, error: 'MODEL_UNKNOWN' }, { status: 400 });
  }
  const skipCache = Boolean(body?.skipCache);
  const advertiserIds = Array.isArray(body?.advertiserIds) ? (body.advertiserIds as unknown[]).map((s) => String(s)) : [];
  const creativeIds = Array.isArray(body?.creativeIds) ? (body.creativeIds as unknown[]).map((s) => String(s)) : [];

  // Role gate — STAFF must scope to assigned advertisers (D363).
  const gate = await checkExtractDomainsRole(session, wsId, advertiserIds);
  if (!gate.ok) return NextResponse.json({ ok: false, error: gate.reason }, { status: 403 });

  // Build WHERE for eligibility.
  const where = buildEligibilityWhere({
    advertiserIds: gate.scope === 'own' ? gate.allowedAdvertiserIds : advertiserIds,
    creativeIds,
    model: model as GeminiVisionModel,
    skipCache,
  });

  const eligibleCount = await prisma.adCreative.count({ where });
  const totalCostUsd = estimateCost({ count: eligibleCount, model: model as GeminiVisionModel });

  // 24h workspace spent — sum AiKeyUsage.costUsd across users in this workspace.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const wsUsers = await prisma.membership.findMany({
    where: { workspaceId: wsId },
    select: { userId: true },
  });
  const userIds = wsUsers.map((m) => m.userId);
  const usage = await prisma.aiKeyUsage.aggregate({
    where: { userId: { in: userIds }, createdAt: { gte: since }, provider: 'gemini' },
    _sum: { costUsd: true },
  });
  const dailySpent = Number(usage._sum.costUsd ?? 0);

  return NextResponse.json({
    ok: true,
    eligibleCount,
    unitCostUsd: eligibleCount > 0 ? totalCostUsd / eligibleCount : 0,
    totalCostUsd,
    dailySpent,
    dailyBudget: null, // Q94 chốt no daily cap
    hardCapPerCall: 5000,
    imgTokensEstimate: IMG_TOKENS_ESTIMATE,
    outputTokensEstimate: OUTPUT_TOKENS_ESTIMATE,
    model,
  });
}

