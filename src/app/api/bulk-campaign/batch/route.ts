// Gemini Batch mode — submit + persist CampaignBatchJob + return job id.
// POST /api/bulk-campaign/batch { domains[], type, model, format,...opts }
// Poll: GET /api/bulk-campaign/batch/[jobId] (không impl trong session này — dùng job detail).
// GET /api/bulk-campaign/batch?jobId=xxx — poll status.

import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { submitGeminiBatch, pollGeminiBatch, geminiBatchItem } from '@/lib/ai/batch';
import { buildCampaignPrompt } from '@/lib/bulk-campaign/prompts';
import { normalizeCampaignType, FORMAT_LIMITS, TYPE_DEFAULTS, type CampaignFormat } from '@/lib/bulk-campaign/templates';
import { parseSite } from '@/lib/bulk-campaign/site-parser';
import { checkBlacklistedDomains } from '@/lib/offers/blacklist-check';
import { prisma } from '@/lib/db';
import { Prisma } from '@prisma/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 600;

const GEN_CONFIG = {
  responseMimeType: 'application/json',
  temperature: 0.7,
  maxOutputTokens: 2048,
  thinkingConfig: { thinkingBudget: 0 },
};

export async function POST(req: Request) {
  const _gate = await checkFeatureApi('campaigns.bulk-generator');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;
  const body = await req.json();
  const domains: string[] = Array.isArray(body?.domains) ? body.domains : [];
  if (!domains.length) return NextResponse.json({ ok: false, error: 'missing domains' }, { status: 400 });

  // IA/N4a · CHẶN blacklist TRƯỚC khi parse + submit Gemini batch (tránh
  // upstream cost). Cùng shape 409 với parse-site + generate — client Nt-4 mock
  // đã đọc `offerName + reason + blockedDomains`. Session không null vì
  // checkCrawlApiRole đã pass.
  if (session) {
    const hits = await checkBlacklistedDomains(session, domains);
    if (hits.length) {
      const first = hits[0];
      return NextResponse.json(
        {
          ok: false,
          error: 'blacklisted',
          offerName: first.offerName,
          reason: first.reason,
          blockedDomains: hits.map((h) => h.domain),
        },
        { status: 409 },
      );
    }
  }

  const model = body.model || 'gemini-2.5-flash';
  const apiKey = body.geminiApiKey || process.env.GEMINI_API_KEY;
  if (!apiKey) return NextResponse.json({ ok: false, error: 'no gemini key' }, { status: 400 });
  const type = normalizeCampaignType(body.type);
  const format = (body.format || 'full') as CampaignFormat;
  const limits = FORMAT_LIMITS[format];

  // Parse tất cả site trước (parallel 3)
  const parsed = await Promise.all(domains.map(async (d) => ({ d, site: await parseSite(d) })));

  const requests = parsed.map(({ d, site }) => {
    const { system, userPrompt } = buildCampaignPrompt({
      type, domain: d, brand: site.brand,
      siteContext: site.siteContext, sitelinks: site.sitelinks,
      headlineCount: limits.headlines, descriptionCount: limits.descriptions, calloutCount: limits.callouts,
      blockedModifiers: TYPE_DEFAULTS[type].negativeKeywords, needKeywords: true,
    });
    return geminiBatchItem(d, system, userPrompt, GEN_CONFIG);
  });

  const submitted = await submitGeminiBatch({ model, apiKey, requests, displayName: `lkcrm-bulk-${Date.now()}` });
  const job = await prisma.campaignBatchJob.create({
    data: {
      batchName: submitted.name,
      status: 'running',
      model,
      totalDomains: domains.length,
      triggeredBy: auth.sub,
      requestPayload: { domains, type, format, siteMeta: parsed.map(({ d, site }) => ({ d, brand: site.brand, url: site.url })) } as unknown as Prisma.InputJsonValue,
    },
  });

  return NextResponse.json({ ok: true, jobId: job.id, batchName: submitted.name });
}

export async function GET(req: Request) {
  const _gate = await checkFeatureApi('campaigns.bulk-generator');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('view', session);
  if (auth instanceof Response) return auth;
  const url = new URL(req.url);
  const jobId = url.searchParams.get('jobId');
  if (!jobId) return NextResponse.json({ ok: false, error: 'missing jobId' }, { status: 400 });
  const job = await prisma.campaignBatchJob.findUnique({ where: { id: jobId } });
  if (!job) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 });

  // Poll upstream nếu chưa done
  if (job.status === 'running') {
    const apiKey = process.env.GEMINI_API_KEY || '';
    try {
      const poll = await pollGeminiBatch({ apiKey, name: job.batchName });
      if (poll.done) {
        await prisma.campaignBatchJob.update({
          where: { id: job.id },
          data: {
            status: poll.succeeded ? 'succeeded' : 'failed',
            completedAt: new Date(),
            lastPolledAt: new Date(),
            completedDomains: poll.responses.length,
            resultPayload: { responses: poll.responses } as unknown as Prisma.InputJsonValue,
          },
        });
      } else {
        await prisma.campaignBatchJob.update({ where: { id: job.id }, data: { lastPolledAt: new Date() } });
      }
      return NextResponse.json({ ok: true, job: { ...job, ...(poll.done ? { status: poll.succeeded ? 'succeeded' : 'failed' } : {}) }, poll });
    } catch (err) {
      return NextResponse.json({ ok: true, job, pollError: (err as Error).message });
    }
  }
  return NextResponse.json({ ok: true, job });
}
