// Bulk Campaign orchestrator (sync mode) — for each domain: parseSite → AI gen → validate → xlsx.

import { fetchWithTimeout, httpError, parseJsonLoose, withRetry } from '../ai/core';
import { GEMINI_RSA_SCHEMA, OPENAI_RSA_SCHEMA } from '../ai/schemas';
import { providerFor } from '../ai/pricing';
import { parseSite } from './site-parser';
import { buildCampaignPrompt } from './prompts';
import { validateLimits, type ValidatedContent } from './character-validator';
import { pickTmSymbol, applyTmSymbolToText, uppercaseBrandInText } from './tm-symbol';
import { buildBrandKeywords } from './keyword-builder';
import { buildXlsxBuffer, buildFilename, auditContentLimits, type BuildXlsxOpts } from './xlsx-builder';
import { TYPE_DEFAULTS, normalizeCampaignType, type CampaignType, type CampaignFormat, FORMAT_LIMITS } from './templates';

const GEMINI_GENERATION_CONFIG = {
  responseMimeType: 'application/json',
  responseSchema: GEMINI_RSA_SCHEMA,
  temperature: 0.7,
  maxOutputTokens: 2048,
  thinkingConfig: { thinkingBudget: 0 },
};

async function callGemini(model: string, apiKey: string, system: string, user: string, signal?: AbortSignal): Promise<string> {
  return withRetry(async () => {
    const res = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: system }] },
          contents: [{ parts: [{ text: user }] }],
          generationConfig: GEMINI_GENERATION_CONFIG,
        }),
      },
      signal,
    );
    if (!res.ok) throw httpError('Gemini', res.status, await res.text().catch(() => ''), res.headers.get('retry-after'));
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text).join('') || '';
    if (!text) throw new Error(`Gemini rỗng (finishReason: ${data?.candidates?.[0]?.finishReason || '?'})`);
    return text;
  }, signal);
}

async function callOpenAi(model: string, apiKey: string, system: string, user: string, signal?: AbortSignal): Promise<string> {
  return withRetry(async () => {
    const res = await fetchWithTimeout(
      'https://api.openai.com/v1/chat/completions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          response_format: { type: 'json_schema', json_schema: { name: 'rsa_assets', strict: false, schema: OPENAI_RSA_SCHEMA } },
          temperature: 0.7,
          max_tokens: 2048,
        }),
      },
      signal,
    );
    if (!res.ok) throw httpError('OpenAI', res.status, await res.text().catch(() => ''), res.headers.get('retry-after'));
    const data = await res.json();
    return data?.choices?.[0]?.message?.content || '';
  }, signal);
}

export type GenerateDomainOpts = {
  domain: string;
  type: CampaignType;
  model: string;
  geminiApiKey?: string;
  openaiApiKey?: string;
  format: CampaignFormat;
  pending: boolean;
  manualCpc: boolean;
  maxCpcValue?: string;
  currency: string;
  budget?: string;
  location?: string;
  exclusion?: string;
  devices?: string;
  path1?: string;
  path2?: string;
  bidStrategy?: 'Maximize clicks' | 'Manual CPC';
  negatives: boolean;
  includeHeadlinePositions?: boolean;
  filenamePrefix?: string;
  filenameSuffix?: string;
  signal?: AbortSignal;
};

export type GeneratedDomain = {
  domain: string;
  brand: string;
  filename: string;
  buffer: Buffer;
  warnings: string[];
  costEstimate?: number;
  refLink?: string;
  finalUrl?: string;
  counts: {
    headlines: number;
    descriptions: number;
    callouts: number;
    sitelinks: number;
    keywords: number;
  };
};

export async function generateForDomain(opts: GenerateDomainOpts): Promise<GeneratedDomain> {
  // 1) Parse site
  const site = await parseSite(opts.domain);
  const brand = site.brand;
  const type = normalizeCampaignType(opts.type);
  const format = opts.format;
  const limits = FORMAT_LIMITS[format];

  // 2) Build prompt + call LLM
  const { system, userPrompt } = buildCampaignPrompt({
    type, domain: opts.domain, brand,
    siteContext: site.siteContext,
    sitelinks: site.sitelinks,
    headlineCount: limits.headlines,
    descriptionCount: limits.descriptions,
    calloutCount: limits.callouts,
    blockedModifiers: TYPE_DEFAULTS[type].negativeKeywords,
    needKeywords: true,
  });

  const provider = providerFor(opts.model);
  const apiKey = provider === 'gemini' ? opts.geminiApiKey : provider === 'openai' ? opts.openaiApiKey : undefined;
  if (!apiKey) throw new Error(`Missing API key for provider ${provider}`);

  const raw = provider === 'gemini'
    ? await callGemini(opts.model, apiKey, system, userPrompt, opts.signal)
    : await callOpenAi(opts.model, apiKey, system, userPrompt, opts.signal);

  const parsed = parseJsonLoose(raw) as {
    headlines?: string[]; descriptions?: string[]; callouts?: string[];
    sitelinkDescriptions?: Array<{ url: string; desc1: string; desc2: string }>;
    keywords?: string[];
  };

  // 3) Apply TM symbol + uppercase brand
  const tm = pickTmSymbol();
  const tf = (arr: string[] = []) => arr.map((t) => applyTmSymbolToText(uppercaseBrandInText(t, brand), brand, tm));
  const contentValidated: ValidatedContent = validateLimits({
    headlines: tf(parsed.headlines || []).slice(0, limits.headlines),
    descriptions: tf(parsed.descriptions || []).slice(0, limits.descriptions),
    callouts: tf(parsed.callouts || []).slice(0, limits.callouts),
    sitelinkDescriptions: (parsed.sitelinkDescriptions || []).slice(0, limits.sitelinks),
    keywords: buildBrandKeywords({
      brand,
      domain: opts.domain,
      swKeywords: [],
      aiKeywords: parsed.keywords || [],
      type,
    }),
  });

  // 4) Build xlsx
  const buildOpts: BuildXlsxOpts = {
    domain: opts.domain,
    brand,
    finalUrl: site.url || `https://${opts.domain}`,
    refLink: site.refLink,
    type,
    format,
    pending: opts.pending,
    manualCpc: opts.manualCpc,
    maxCpcValue: opts.maxCpcValue,
    currency: opts.currency,
    budget: opts.budget,
    location: opts.location,
    exclusion: opts.exclusion,
    devices: opts.devices,
    path1: opts.path1,
    path2: opts.path2,
    bidStrategy: opts.bidStrategy,
    negatives: opts.negatives,
    includeHeadlinePositions: opts.includeHeadlinePositions,
    content: contentValidated,
    sitelinks: site.sitelinks.slice(0, limits.sitelinks),
  };

  const buffer = buildXlsxBuffer(buildOpts);
  const filename = buildFilename({
    prefix: opts.filenamePrefix,
    currency: opts.currency,
    pending: opts.pending,
    manualCpc: opts.manualCpc,
    brand,
    suffix: opts.filenameSuffix,
  });
  const warnings = auditContentLimits(contentValidated);

  return {
    domain: opts.domain,
    brand,
    filename,
    buffer,
    warnings,
    refLink: site.refLink,
    finalUrl: site.url || `https://${opts.domain}`,
    counts: {
      headlines: contentValidated.headlines.length,
      descriptions: contentValidated.descriptions.length,
      callouts: contentValidated.callouts.length,
      sitelinks: (site.sitelinks || []).slice(0, limits.sitelinks).length,
      keywords: contentValidated.keywords.length,
    },
  };
}
