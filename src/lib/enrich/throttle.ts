// K-TRAFFIC-V2-α · D385 (2026-09-11) — RPS throttler + retry chain.
// One throttler instance PER API key (in-memory Map keyed by keyHash).
// Reference: plans/_standing/references/GOANYAPI.md §2.2 (5 RPS · Retry-After) · §4.4 (chain).

import crypto from 'node:crypto';
import { ProviderError, type ProviderErrorCode } from './provider';

const RPS_CAP = 5;
const MIN_GAP_MS = 1000 / RPS_CAP;   // 200ms

interface ThrottleBucket {
  lastRunAt: number;
}

const throttlers = new Map<string, ThrottleBucket>();

function keyHash(apiKey: string): string {
  return crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 16);
}

function getBucket(apiKey: string): ThrottleBucket {
  const k = keyHash(apiKey);
  let b = throttlers.get(k);
  if (!b) { b = { lastRunAt: 0 }; throttlers.set(k, b); }
  return b;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function throttled5Rps<T>(apiKey: string, fn: () => Promise<T>): Promise<T> {
  const bucket = getBucket(apiKey);
  const now = Date.now();
  const wait = Math.max(0, bucket.lastRunAt + MIN_GAP_MS - now);
  if (wait > 0) await sleep(wait);
  bucket.lastRunAt = Date.now();
  return fn();
}

export interface RetryOptions {
  maxAttempts?: number;
  baseBackoffMs?: number;
}

export async function callWithRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const max = opts.maxAttempts ?? 3;
  const base = opts.baseBackoffMs ?? 1000;
  let lastErr: unknown;
  for (let i = 0; i < max; i++) {
    try { return await fn(); }
    catch (err) {
      lastErr = err;
      if (!(err instanceof ProviderError)) {
        if (i < max - 1) await sleep(base * Math.pow(2, i));
        continue;
      }
      if (FATAL_CODES.has(err.code)) throw err;
      if (err.code === 'rate_limit_exceeded') {
        const wait = (err.retryAfter ?? 1) * 1000;
        if (i < max - 1) await sleep(wait);
        continue;
      }
      if (i < max - 1) await sleep(base * Math.pow(2, i));
    }
  }
  throw lastErr;
}

export const FATAL_CODES: ReadonlySet<ProviderErrorCode> = new Set([
  'invalid_params',
  'invalid_api_key',
  'missing_api_key',
  'invalid_api_key_owner',
  'insufficient_credits',
  'validation_failure',
  'abort',
]);

export function __resetThrottlersForTests() {
  throttlers.clear();
}

export function __getMinGapMsForTests(): number {
  return MIN_GAP_MS;
}
