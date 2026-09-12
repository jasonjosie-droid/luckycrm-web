// K-TRAFFIC-V2-α · T3 · throttle.ts source-truth guard.
//
// throttle.ts is .ts (no runtime import from .mjs test runner). Verify constants + retry logic
// via readFileSync + regex. RULES §3.5: NO hits to api.goanyapi.com — we don't fetch here either.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src', 'lib', 'enrich', 'throttle.ts'), 'utf8');

test('T3-01 · RPS cap set to 5 (GoAnyAPI user-scope limit)', () => {
  assert.match(SRC, /const RPS_CAP\s*=\s*5\b/);
});

test('T3-02 · MIN_GAP_MS = 1000 / RPS_CAP = 200ms (vế ⑥ RESPONSE TIME anchor)', () => {
  assert.match(SRC, /const MIN_GAP_MS\s*=\s*1000\s*\/\s*RPS_CAP/);
});

test('T3-03 · throttled5Rps<T>(apiKey, fn) exported async', () => {
  assert.match(SRC, /export async function throttled5Rps<T>\(apiKey:\s*string,\s*fn:\s*\(\)\s*=>\s*Promise<T>\):\s*Promise<T>/);
});

test('T3-04 · throttled5Rps sleeps by (lastRunAt + MIN_GAP_MS - now) diff — per-key spacing', () => {
  assert.match(SRC, /const wait\s*=\s*Math\.max\(0,\s*bucket\.lastRunAt\s*\+\s*MIN_GAP_MS\s*-\s*now\)/);
});

test('T3-05 · Bucket keyed by SHA-256 hash of apiKey (16-hex prefix) — no plaintext key in Map key', () => {
  assert.match(SRC, /crypto\.createHash\(['"]sha256['"]\)\.update\(apiKey\)\.digest\(['"]hex['"]\)\.slice\(0,\s*16\)/);
});

test('T3-06 · callWithRetry default maxAttempts = 3', () => {
  assert.match(SRC, /opts\.maxAttempts\s*\?\?\s*3/);
});

test('T3-07 · callWithRetry default baseBackoffMs = 1000', () => {
  assert.match(SRC, /opts\.baseBackoffMs\s*\?\?\s*1000/);
});

test('T3-08 · FATAL_CODES set contains 7 no-retry codes', () => {
  const fatalBlock = SRC.match(/FATAL_CODES[^=]*=\s*new Set\(\[([\s\S]*?)\]/)?.[1] ?? '';
  const fatalExpected = ['invalid_params', 'invalid_api_key', 'missing_api_key', 'invalid_api_key_owner',
    'insufficient_credits', 'validation_failure', 'abort'];
  for (const c of fatalExpected) {
    assert.ok(fatalBlock.includes(`'${c}'`), `FATAL_CODES missing '${c}'`);
  }
});

test('T3-09 · rate_limit_exceeded branch sleeps by (retryAfter ?? 1) * 1000 — honors Retry-After header', () => {
  assert.match(SRC, /err\.code\s*===\s*'rate_limit_exceeded'/);
  assert.match(SRC, /err\.retryAfter\s*\?\?\s*1\)\s*\*\s*1000/);
});

test('T3-10 · non-fatal ProviderError branch uses exp backoff (base * 2^i)', () => {
  assert.match(SRC, /sleep\(base\s*\*\s*Math\.pow\(2,\s*i\)\)/);
});

test('T3-11 · FATAL codes short-circuit throw (no retry)', () => {
  assert.match(SRC, /if\s*\(FATAL_CODES\.has\(err\.code\)\)\s*throw err/);
});

test('T3-12 · non-ProviderError also retries (network/generic errors caught + backoff)', () => {
  assert.match(SRC, /if\s*\(!\(err instanceof ProviderError\)\)/);
});

test('T3-13 · __resetThrottlersForTests helper exported (test isolation between suites)', () => {
  assert.match(SRC, /export function __resetThrottlersForTests\(\)/);
  assert.match(SRC, /throttlers\.clear\(\)/);
});

test('T3-14 · throttle.ts imports ProviderError type from ./provider (interface source of truth)', () => {
  assert.match(SRC, /import\s*\{\s*ProviderError,\s*type ProviderErrorCode\s*\}\s*from\s*['"]\.\/provider['"]/);
});

test('T3-15 · throttle.ts has NO import of node-fetch / fetch mock library — pure timing/retry only', () => {
  assert.doesNotMatch(SRC, /from\s*['"]node-fetch['"]/);
  assert.doesNotMatch(SRC, /from\s*['"]undici['"]/);
});
