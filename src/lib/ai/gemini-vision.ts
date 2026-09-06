// K-ADS-SCANNER-UX-EXTRACT · D358 · O4 (OUTBOUND generic) — Gemini Vision wrapper.
//
// Two exports:
//   extractDomainFromImage()  — domain-specific, used by /api/ads-scanner/extract-domains.
//   callGeminiVision()        — generic; other LKCRM Vision consumers pass their own prompt.
//
// Pattern reused from luckyads-extension/background.js:1281-1332 (K11 INBOUND anchor).
// Batch/throttle/retry is caller responsibility — this file is the single-call primitive.
//
// resolveKey(session, provider) POSITIONAL per K3 anchor (src/lib/ai/key-resolver.ts:39-98).

import { resolveKey, recordUsage, MissingKeyError } from './key-resolver';
import type { AiProvider } from './providers';
import type { GeminiVisionModel } from './gemini-vision-pricing.d.mts';
import { PRICING_PER_1M, IMG_TOKENS_ESTIMATE, OUTPUT_TOKENS_ESTIMATE } from './gemini-vision-pricing.mjs';

const PROMPT_EXTRACT_DOMAIN =
  'Identify the website domain shown in this advertisement image (e.g. "example.com"). ' +
  'Return ONLY the domain on a single line — no protocol, no path, no quotes, no extra words. ' +
  'If no domain is clearly visible, return exactly: unknown';

const TLD_ALLOW = new Set([
  'com','net','org','io','co','app','ai','xyz','online','store','site','info','biz','me',
  'gg','link','live','shop','vip','club','fun','pro','tech','world',
  'us','uk','de','fr','vn','ca','au','jp','cn','sg','in','br','mx','es','it','nl','se','no','pl','ru','tr','za','id',
  'kr','ph','th','my','hk','tw',
]);

const FQDN_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export type ParseResult =
  | { ok: true; domain: string }
  | { ok: false; reason: 'empty' | 'unknown' | 'no-dot' | 'invalid-fqdn' | 'blocked-tld' | 'too-long' | 'blocklist' };

/**
 * Normalize + validate raw Vision response string → domain or reject.
 * Strip protocol, path, quotes; lowercase; run FQDN regex + TLD allow-list + 253-char cap (L8).
 */
export function parseDomainResponse(raw: string): ParseResult {
  if (typeof raw !== 'string') return { ok: false, reason: 'empty' };
  let s = raw.trim().toLowerCase();
  if (!s) return { ok: false, reason: 'empty' };
  if (s === 'unknown') return { ok: false, reason: 'unknown' };
  // Strip protocol + www + path + query + fragment; keep first token
  s = s.replace(/^https?:\/\//, '');
  s = s.replace(/^www\./, '');
  s = s.split(/[\/\s?#]/)[0] ?? '';
  s = s.replace(/[^a-z0-9.-]/g, '');
  if (!s || s === 'unknown') return { ok: false, reason: 'empty' };
  if (!s.includes('.')) return { ok: false, reason: 'no-dot' };
  if (s.length > 253) return { ok: false, reason: 'too-long' };
  if (/^(example|localhost)\./.test(s) || s === 'example.com' || s === 'localhost') {
    return { ok: false, reason: 'blocklist' };
  }
  if (!FQDN_RE.test(s)) return { ok: false, reason: 'invalid-fqdn' };
  const tld = s.split('.').pop() ?? '';
  if (!TLD_ALLOW.has(tld)) return { ok: false, reason: 'blocked-tld' };
  return { ok: true, domain: s };
}

export type CallGeminiVisionInput = {
  session: { userId: number; role: string };
  imageBlob: { mimeType: string; base64: string };
  prompt: string;
  model: GeminiVisionModel;
  endpoint: string; // for AiKeyUsage audit
  kind?: string | null;
  signal?: AbortSignal;
  timeoutMs?: number;
};

export type CallGeminiVisionResult = {
  raw: string;
  tokensIn: number | null;
  tokensOut: number | null;
  costUsd: number | null;
  model: GeminiVisionModel;
};

/**
 * Generic Vision call. Handles resolveKey + fetch + retry + recordUsage.
 * Caller supplies prompt (domain extraction is one consumer; other LKCRM Vision use cases
 * can build own prompt via same primitive — O4 OUTBOUND).
 *
 * Retry policy: 3 attempts, linear backoff 400 + attempt*200 ms.
 * 429: caller's throttle table decides; this fn respects Retry-After header on 429 up to 60s.
 */
export async function callGeminiVision(input: CallGeminiVisionInput): Promise<CallGeminiVisionResult> {
  const { session, imageBlob, prompt, model, endpoint, kind = null, signal, timeoutMs = 60_000 } = input;

  let keyRes;
  try {
    keyRes = await resolveKey(session, 'gemini' as AiProvider);
  } catch (err) {
    if (err instanceof MissingKeyError) throw err;
    throw err;
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(keyRes.key)}`;
  const body = {
    contents: [
      {
        parts: [
          { inlineData: { mimeType: imageBlob.mimeType, data: imageBlob.base64 } },
          { text: prompt },
        ],
      },
    ],
    generationConfig: { temperature: 0, maxOutputTokens: 32, responseMimeType: 'text/plain' },
  };

  const MAX_ATTEMPTS = 3;
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    const onAbort = () => ac.abort();
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ac.signal,
      });

      if (resp.status === 429) {
        const retryAfter = Number(resp.headers.get('Retry-After') ?? '0');
        const wait = Math.min(60_000, retryAfter > 0 ? retryAfter * 1000 : Math.min(60_000, 2 ** attempt * 1000));
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        if (attempt < MAX_ATTEMPTS - 1) {
          await sleep(wait, signal);
          continue;
        }
        lastErr = new Error(`gemini-vision 429 after ${MAX_ATTEMPTS} attempts`);
        break;
      }

      if (!resp.ok) {
        const text = await resp.text().catch(() => '');
        lastErr = new Error(`gemini-vision http ${resp.status}: ${text.slice(0, 300)}`);
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        if (attempt < MAX_ATTEMPTS - 1) {
          await sleep(400 + attempt * 200, signal);
          continue;
        }
        break;
      }

      const json = await resp.json() as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      };
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);

      const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      const tokensIn = json?.usageMetadata?.promptTokenCount ?? null;
      const tokensOut = json?.usageMetadata?.candidatesTokenCount ?? null;
      const p = PRICING_PER_1M[model];
      const costUsd = (tokensIn != null && tokensOut != null && p)
        ? (tokensIn * p.input + tokensOut * p.output) / 1_000_000
        : null;

      // Best-effort audit (M15: always record on success or error path via finally in caller).
      recordUsage({
        userId: session.userId,
        effectiveKeyId: keyRes.aiKeyId,
        provider: 'gemini',
        endpoint,
        kind,
        tokensIn,
        tokensOut,
        costUsd,
        status: 'SUCCESS',
      }).catch(() => {});

      return { raw, tokensIn, tokensOut, costUsd, model };
    } catch (err) {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      if (signal?.aborted) throw err;
      lastErr = err;
      if (attempt < MAX_ATTEMPTS - 1) {
        await sleep(400 + attempt * 200, signal);
        continue;
      }
    }
  }

  // All retries exhausted.
  const message = lastErr instanceof Error ? lastErr.message : String(lastErr ?? 'unknown');
  recordUsage({
    userId: session.userId,
    effectiveKeyId: keyRes.aiKeyId,
    provider: 'gemini',
    endpoint,
    kind,
    tokensIn: null,
    tokensOut: null,
    costUsd: null,
    status: 'ERROR',
    errorMessage: message.slice(0, 500),
  }).catch(() => {});
  throw new Error(message);
}

export type ExtractDomainInput = {
  session: { userId: number; role: string };
  imageBlob: { mimeType: string; base64: string };
  model: GeminiVisionModel;
  endpoint: string;
  signal?: AbortSignal;
};

export type ExtractDomainResult =
  | { status: 'ok'; domain: string; tokensIn: number | null; tokensOut: number | null; costUsd: number | null; model: GeminiVisionModel }
  | { status: 'unextractable'; reason: string; tokensIn: number | null; tokensOut: number | null; costUsd: number | null; model: GeminiVisionModel };

/**
 * Domain-extraction convenience wrapper — 1 consumer of callGeminiVision().
 * Runs the extension-verbatim PROMPT_EXTRACT_DOMAIN + parseDomainResponse validation.
 */
export async function extractDomainFromImage(input: ExtractDomainInput): Promise<ExtractDomainResult> {
  const res = await callGeminiVision({
    session: input.session,
    imageBlob: input.imageBlob,
    prompt: PROMPT_EXTRACT_DOMAIN,
    model: input.model,
    endpoint: input.endpoint,
    kind: 'ads-extract-domain',
    signal: input.signal,
  });
  const parsed = parseDomainResponse(res.raw);
  if (parsed.ok) {
    return {
      status: 'ok',
      domain: parsed.domain,
      tokensIn: res.tokensIn,
      tokensOut: res.tokensOut,
      costUsd: res.costUsd,
      model: res.model,
    };
  }
  return {
    status: 'unextractable',
    reason: parsed.reason,
    tokensIn: res.tokensIn,
    tokensOut: res.tokensOut,
    costUsd: res.costUsd,
    model: res.model,
  };
}

export { IMG_TOKENS_ESTIMATE, OUTPUT_TOKENS_ESTIMATE, PROMPT_EXTRACT_DOMAIN };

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
