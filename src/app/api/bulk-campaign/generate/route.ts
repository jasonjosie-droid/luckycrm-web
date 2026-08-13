// POST /api/bulk-campaign/generate — sync mode, SSE stream per-domain generate → zip base64 return khi done.
// Body: { domains[], type, model, format, pending, manualCpc, currency, ...GenerateDomainOpts }
// Auth: crawl.trigger.

import { getSession } from '@/lib/auth';
import { checkFeatureApi } from '@/lib/entitlements';
import { checkCrawlApiRole } from '@/lib/access/crawler-gate';
import { sseResponse } from '@/lib/sse';
import { generateForDomain, type GenerateDomainOpts } from '@/lib/bulk-campaign/generator';
import { checkBlacklistedDomains } from '@/lib/offers/blacklist-check';
import JSZip from 'jszip';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 600;

export async function POST(req: Request) {
  const _gate = await checkFeatureApi('campaigns.bulk-generator');
  if (_gate instanceof Response) return _gate;
  const session = await getSession();
  const auth = await checkCrawlApiRole('trigger', session);
  if (auth instanceof Response) return auth;

  const body = await req.json();
  const domains: string[] = Array.isArray(body?.domains) ? body.domains : [];
  if (!domains.length) return new Response(JSON.stringify({ ok: false, error: 'missing domains' }), { status: 400 });

  // IA/N4a · CHẶN blacklist TRƯỚC khi mở SSE stream — nếu 1 domain trong batch
  // thuộc offer BLACKLISTED workspace, trả 409 luôn với offerName + reason của
  // hit ĐẦU + blockedDomains (client dùng để đánh dấu per-row). Không silent
  // skip. Session không null vì checkCrawlApiRole đã pass.
  if (session) {
    const hits = await checkBlacklistedDomains(session, domains);
    if (hits.length) {
      const first = hits[0];
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'blacklisted',
          offerName: first.offerName,
          reason: first.reason,
          blockedDomains: hits.map((h) => h.domain),
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      );
    }
  }

  const perDomainOverride = (body.perDomainOverride && typeof body.perDomainOverride === 'object')
    ? body.perDomainOverride as Record<string, { type?: string; budget?: string; location?: string; exclusion?: string; devices?: string }>
    : {};

  const baseOpts: Omit<GenerateDomainOpts, 'domain' | 'signal'> = {
    type: body.type || 'physical',
    model: body.model || 'gemini-2.5-flash',
    geminiApiKey: body.geminiApiKey || process.env.GEMINI_API_KEY,
    openaiApiKey: body.openaiApiKey || process.env.OPENAI_API_KEY,
    format: body.format || 'full',
    pending: !!body.pending,
    manualCpc: !!body.manualCpc,
    maxCpcValue: body.maxCpcValue,
    currency: body.currency || 'UAH',
    budget: body.budget,
    location: body.location,
    exclusion: body.exclusion,
    devices: body.devices,
    path1: body.path1,
    path2: body.path2,
    bidStrategy: body.bidStrategy,
    negatives: body.negatives !== false,
    includeHeadlinePositions: !!body.includeHeadlinePositions,
    filenamePrefix: body.filenamePrefix,
    filenameSuffix: body.filenameSuffix,
  };

  return sseResponse(async (send, abortSignal) => {
    send('status', { message: `Generate bắt đầu — ${domains.length} domain.` });
    const files: Array<{ filename: string; buffer: Buffer }> = [];
    let done = 0;
    for (const domain of domains) {
      if (abortSignal.aborted) { send('status', { message: 'Cancelled.' }); break; }
      try {
        send('status', { message: `[${done + 1}/${domains.length}] ${domain} — parsing site + AI…` });
        const rowOverride = perDomainOverride[domain] || {};
        const mergedOpts: GenerateDomainOpts = {
          ...baseOpts,
          domain,
          signal: abortSignal,
          type: (rowOverride.type as GenerateDomainOpts['type']) || baseOpts.type,
          budget: rowOverride.budget || baseOpts.budget,
          location: rowOverride.location ?? baseOpts.location,
          exclusion: rowOverride.exclusion ?? baseOpts.exclusion,
          devices: rowOverride.devices ?? baseOpts.devices,
        };
        const result = await generateForDomain(mergedOpts);
        files.push({ filename: result.filename, buffer: result.buffer });
        send('generated', {
          domain, brand: result.brand, filename: result.filename,
          warnings: result.warnings, size: result.buffer.byteLength,
          refLink: result.refLink, finalUrl: result.finalUrl,
          counts: result.counts,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        send('failed', { domain, error: message });
      }
      done++;
      send('progress', { done, total: domains.length, percent: Math.round((done / domains.length) * 100) });
    }

    if (files.length === 0) {
      send('done', { total: 0, zipped: false });
      return;
    }

    // Zip all files → base64 to client (for small batches; larger batches should use download endpoint P7.G.6)
    try {
      const zip = new JSZip();
      for (const f of files) zip.file(f.filename, f.buffer);
      const zipBuf: Buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '-');
      const zipName = `${stamp} bulkCampaign.zip`;
      send('done', {
        total: files.length,
        zipped: true,
        zipName,
        zipBase64: zipBuf.toString('base64'),
      });
    } catch (err) {
      send('done', { total: files.length, zipped: false, zipError: (err as Error).message });
    }
  }, req);
}
