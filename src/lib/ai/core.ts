// LLM core primitives (P4 additive) — shared fetch/retry/timeout cho new pipeline (parser LLM fallback, bulk campaign gen).
// Existing gemini.ts/openai.ts/claude.ts giữ nguyên (bảo tồn AiKey resolver chain đã ship N1).
// Port pattern từ LuckyAds lib/llm.js.

export const CALL_TIMEOUT_MS = 60_000;
export const MAX_ATTEMPTS = 3;
export const MAX_OUTPUT_TOKENS = 2048;
const RETRYABLE_STATUS = new Set([408, 409, 429, 500, 502, 503, 504]);

export type LlmError = Error & {
  status?: number;
  retryable?: boolean;
  retryAfterMs?: number;
};

export function httpError(provider: string, status: number, body: string, retryAfterHeader: string | null): LlmError {
  const err = new Error(`${provider} HTTP ${status}: ${String(body).slice(0, 300)}`) as LlmError;
  err.status = status;
  err.retryable = RETRYABLE_STATUS.has(status);
  const seconds = Number(retryAfterHeader);
  err.retryAfterMs = Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds * 1000, 30_000) : 0;
  return err;
}

// fetch với timeout private + chain external abort signal (cancel button).
export async function fetchWithTimeout(url: string, options: RequestInit, externalSignal?: AbortSignal): Promise<Response> {
  const controller = new AbortController();
  const relay = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', relay, { once: true });
  }
  const timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), CALL_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', relay);
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    if (signal) signal.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
  });
}

// Classified retry: bail external abort + 4xx non-429; retry transient với exp backoff + jitter + honor Retry-After.
export async function withRetry<T>(invoke: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await invoke();
    } catch (err) {
      if (signal?.aborted) throw err;
      const e = err as LlmError;
      if (e?.status && !e.retryable) throw err;
      if (attempt >= MAX_ATTEMPTS) throw err;
      const backoff = e?.retryAfterMs || (Math.min(8000, 500 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 300));
      await sleep(backoff, signal);
    }
  }
}

// Loose JSON parse — strip code fence + find first `{`..`}` block.
export function parseJsonLoose(text: string): unknown {
  const trimmed = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Không tìm thấy JSON trong phản hồi AI.');
  return JSON.parse(trimmed.slice(start, end + 1));
}
