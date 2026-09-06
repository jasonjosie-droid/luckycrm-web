// K-ADS-SCANNER-UX-EXTRACT · CP-1 · D358 · Extract All SSE route.
//
// Contract:
//   POST body: { advertiserIds?: string[], creativeIds?: string[], model, skipCache? }
//   Response:  text/event-stream (K2 anchor · ReadableStream fetch+getReader loop)
//   Events:    session · progress · row-ok · row-error · row-skipped · row-unextractable · done · cancelled · error
//
// Concurrency: 1 job per workspace at a time (C5). Second POST returns 409 with active user id.
// Row lock: UPDATE ... WHERE extractedDomain IS NULL RETURNING id — 0 rows means another
// worker won the race for that creative (best-effort skip, log, continue).
//
// Cancel: req.signal.abort() on tab-close OR DELETE /api/ads-scanner/extract-status.
// Cost audit: recordUsage() fires inside gemini-vision.ts on both SUCCESS and ERROR paths.
// STAFF gate: checkExtractDomainsRole restricts advertiserIds to assigned offers (D363).

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireSession, getEffectiveRole } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { resolveKey, MissingKeyError } from '@/lib/ai/key-resolver';
import { extractDomainFromImage } from '@/lib/ai/gemini-vision';
import {
  isGeminiVisionModel,
} from '@/lib/ai/gemini-vision-pricing.mjs';
import type { GeminiVisionModel } from '@/lib/ai/gemini-vision-pricing.d.mts';
import { checkExtractDomainsRole } from '@/lib/access/extract-domains-gate';
import { sseResponse } from '@/lib/sse';
import {
  activeExtractJob,
  startExtractJob,
  endExtractJob,
  bumpExtractJob,
} from '@/lib/ads-scanner/extract-job-store';
import { buildEligibilityWhere } from '@/lib/ads-scanner/eligibility';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 900;

const HARD_CAP_PER_CALL = 5000; // safety net, Q94 chốt no daily budget

// D358 M5 · per-model throttle floor (ms between calls). Env override GEMINI_THROTTLE_MS_<MODEL>.
const THROTTLE_MS: Record<GeminiVisionModel, number> = {
  'gemini-2.5-flash-lite': 100,
  'gemini-2.0-flash':      300,
  'gemini-2.5-flash':      300,
  'gemini-2.5-pro':        4000, // free-tier 15 RPM
};

function throttleFor(model: GeminiVisionModel): number {
  const envKey = `GEMINI_THROTTLE_MS_${model.replace(/[.-]/g, '_').toUpperCase()}`;
  const env = Number(process.env[envKey]);
  if (Number.isFinite(env) && env >= 0) return env;
  return THROTTLE_MS[model];
}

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
  const advertiserIdsIn = Array.isArray(body?.advertiserIds) ? (body.advertiserIds as unknown[]).map(String) : [];
  const creativeIdsIn = Array.isArray(body?.creativeIds) ? (body.creativeIds as unknown[]).map(String) : [];

  const gate = await checkExtractDomainsRole(session, wsId, advertiserIdsIn);
  if (!gate.ok) return NextResponse.json({ ok: false, error: gate.reason }, { status: 403 });

  const effectiveAdvertiserIds =
    gate.scope === 'own' ? gate.allowedAdvertiserIds : advertiserIdsIn;

  // Preflight AI key — fail fast so client can show grant-request UI.
  try {
    await resolveKey({ userId: session.sub, role: session.role }, 'gemini');
  } catch (err) {
    if (err instanceof MissingKeyError) {
      return NextResponse.json({ ok: false, error: 'AI_KEY_UNAVAILABLE' }, { status: 403 });
    }
    throw err;
  }

  const where = buildEligibilityWhere({
    advertiserIds: effectiveAdvertiserIds,
    creativeIds: creativeIdsIn,
    model: model as GeminiVisionModel,
    skipCache,
  });

  const eligible = await prisma.adCreative.findMany({
    where,
    select: { id: true, imageUrl: true, advertiserId: true, format: true, creativeId: true },
    orderBy: { crawledAt: 'desc' },
  });

  if (eligible.length > HARD_CAP_PER_CALL) {
    return NextResponse.json({
      ok: false,
      error: 'COUNT_TOO_LARGE',
      eligibleCount: eligible.length,
      hardCap: HARD_CAP_PER_CALL,
    }, { status: 400 });
  }

  // Workspace singleton acquire (C5).
  const acquire = startExtractJob({
    workspaceId: wsId,
    userId: session.sub,
    model,
    total: eligible.length,
  });
  if (acquire.conflict) {
    return NextResponse.json({
      ok: false,
      error: 'EXTRACT_ALREADY_RUNNING',
      activeBy: acquire.existing.userId,
      startedAt: acquire.existing.startedAt,
    }, { status: 409 });
  }

  const throttleMs = throttleFor(model as GeminiVisionModel);

  return sseResponse(async (send, abortSignal) => {
    // Bridge job store's AC to req abort — DELETE /extract-status → aborts here.
    const jobAc = acquire.job.ac;
    const onJobAbort = () => { /* SSE worker checks abortSignal on each iteration */ };
    jobAc.signal.addEventListener('abort', onJobAbort, { once: true });

    send('session', { total: eligible.length, model, throttleMs });

    let lastCallAt = 0;
    try {
      for (const cr of eligible) {
        if (abortSignal.aborted || jobAc.signal.aborted) break;
        if (!cr.imageUrl) {
          bumpExtractJob(wsId, { done: 1, error: 1 });
          send('row-skipped', { id: cr.id, reason: 'no-image' });
          continue;
        }

        // Row-level atomic reserve — set a sentinel that fails idempotently.
        // We use raw SQL because Prisma's updateMany returns count but not RETURNING;
        // we conditionally UPDATE only if extractedDomain still eligible per skipCache/model.
        const reserved = skipCache
          ? await prisma.$executeRaw`
              UPDATE "AdCreative"
                 SET "domainExtractedAt" = NOW(),
                     "domainExtractedModel" = ${model}
               WHERE "id" = ${cr.id}
            `
          : await prisma.$executeRaw`
              UPDATE "AdCreative"
                 SET "domainExtractedAt" = NOW(),
                     "domainExtractedModel" = ${model}
               WHERE "id" = ${cr.id}
                 AND (
                   "extractedDomain" IS NULL
                   OR ("extractedDomain" = 'UNEXTRACTABLE' AND "domainExtractedModel" IS DISTINCT FROM ${model})
                 )
            `;
        if (reserved === 0) {
          bumpExtractJob(wsId, { done: 1 });
          send('row-skipped', { id: cr.id, reason: 'race' });
          continue;
        }

        // Throttle per model.
        const now = Date.now();
        const wait = Math.max(0, throttleMs - (now - lastCallAt));
        if (wait > 0) await sleep(wait, abortSignal);
        lastCallAt = Date.now();
        if (abortSignal.aborted || jobAc.signal.aborted) break;

        try {
          // Fetch + base64-encode the image.
          const img = await fetchImageBase64(cr.imageUrl, abortSignal);
          if (!img) {
            await prisma.adCreative.update({
              where: { id: cr.id },
              data: { extractedDomain: 'UNEXTRACTABLE', domainSource: 'vision-gemini' },
            });
            bumpExtractJob(wsId, { done: 1, unextractable: 1 });
            send('row-unextractable', { id: cr.id, reason: 'image-fetch-failed' });
            continue;
          }

          const res = await extractDomainFromImage({
            session: { userId: session.sub, role: session.role },
            imageBlob: img,
            model: model as GeminiVisionModel,
            endpoint: '/api/ads-scanner/extract-domains',
            signal: abortSignal,
          });

          if (res.status === 'ok') {
            await prisma.adCreative.update({
              where: { id: cr.id },
              data: {
                extractedDomain: res.domain,
                domainSource: 'vision-gemini',
                domainExtractedAt: new Date(),
                domainExtractedModel: model,
              },
            });
            bumpExtractJob(wsId, { done: 1, ok: 1, costUsd: res.costUsd ?? 0 });
            send('row-ok', { id: cr.id, domain: res.domain, costUsd: res.costUsd });
          } else {
            await prisma.adCreative.update({
              where: { id: cr.id },
              data: {
                extractedDomain: 'UNEXTRACTABLE',
                domainSource: 'vision-gemini',
                domainExtractedAt: new Date(),
                domainExtractedModel: model,
              },
            });
            bumpExtractJob(wsId, { done: 1, unextractable: 1, costUsd: res.costUsd ?? 0 });
            send('row-unextractable', { id: cr.id, reason: res.reason, costUsd: res.costUsd });
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          if (message === 'Aborted' || message.includes('Aborted')) break;
          bumpExtractJob(wsId, { done: 1, error: 1 });
          send('row-error', { id: cr.id, message: message.slice(0, 300) });
        }

        const snap = activeExtractJob(wsId);
        if (snap) {
          send('progress', {
            done: snap.done,
            total: snap.total,
            ok: snap.ok,
            error: snap.error,
            unextractable: snap.unextractable,
            costUsd: snap.costUsd,
          });
        }
      }

      const snap = activeExtractJob(wsId);
      if (abortSignal.aborted || jobAc.signal.aborted) {
        send('cancelled', snap ?? {});
      } else {
        send('done', snap ?? {});
      }
    } finally {
      endExtractJob(wsId);
    }
  }, req);
}

async function fetchImageBase64(
  url: string,
  signal: AbortSignal,
): Promise<{ mimeType: string; base64: string } | null> {
  try {
    const resp = await fetch(url, {
      signal,
      headers: { 'User-Agent': 'LuckyCRM-AdsScanner/1.0' },
      cache: 'no-store',
    });
    if (!resp.ok) return null;
    const mimeType = resp.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length === 0 || buf.length > 20 * 1024 * 1024) return null;
    return { mimeType, base64: buf.toString('base64') };
  } catch {
    return null;
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
