// K-TRAFFIC-V2-γ · [SWAP-α-ENV] source-truth guard.
// Verify both enrich routes purge env-read + consume β resolveEnrichmentKey + emit 403 / SSE-failed on MissingKeyError.
// Assertion target ≥ 8 (§5 test table row 10 · Master 2 upgrade).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SINGLE = readFileSync(join(ROOT, 'src', 'app', 'api', 'enrich', '[domain]', 'route.ts'), 'utf8');
const BATCH = readFileSync(join(ROOT, 'src', 'app', 'api', 'traffic-batches', '[id]', 'enrich', 'route.ts'), 'utf8');

test('SWAP-01 · SINGLE route grep-clean of process.env.SITEDATA_GOANY_API_KEY (D386 · post-α SWAP)', () => {
  assert.doesNotMatch(SINGLE, /process\.env\.SITEDATA_GOANY_API_KEY/);
});

test('SWAP-02 · BATCH route grep-clean of process.env.SITEDATA_GOANY_API_KEY', () => {
  assert.doesNotMatch(BATCH, /process\.env\.SITEDATA_GOANY_API_KEY/);
});

test('SWAP-03 · SINGLE route imports resolveEnrichmentKey + MissingEnrichmentKeyError from β', () => {
  assert.match(SINGLE, /import\s*\{\s*resolveEnrichmentKey,\s*MissingEnrichmentKeyError\s*\}\s*from\s*['"]@\/lib\/enrichment\/key-resolver['"]/);
});

test('SWAP-04 · BATCH route imports resolveEnrichmentKey + MissingEnrichmentKeyError from β', () => {
  assert.match(BATCH, /import\s*\{\s*resolveEnrichmentKey,\s*MissingEnrichmentKeyError\s*\}\s*from\s*['"]@\/lib\/enrichment\/key-resolver['"]/);
});

test('SWAP-05 · SINGLE route calls resolveEnrichmentKey(session, providerId) positional (landed β signature)', () => {
  assert.match(SINGLE, /resolveEnrichmentKey\(\s*\{\s*userId:\s*session!\.sub,\s*role:\s*session!\.role\s*\},\s*providerId,?\s*\)/);
});

test('SWAP-06 · BATCH route calls resolveEnrichmentKey positional', () => {
  assert.match(BATCH, /resolveEnrichmentKey\(\s*\{\s*userId:\s*session!\.sub,\s*role:\s*session!\.role\s*\},\s*providerId,?\s*\)/);
});

test('SWAP-07 · SINGLE route returns 403 on MissingEnrichmentKeyError', () => {
  assert.match(SINGLE, /err\s+instanceof\s+MissingEnrichmentKeyError/);
  assert.match(SINGLE, /status:\s*403/);
});

test('SWAP-08 · BATCH route emits SSE `failed` on MissingEnrichmentKeyError + `done`', () => {
  assert.match(BATCH, /err\s+instanceof\s+MissingEnrichmentKeyError/);
  assert.match(BATCH, /send\(['"]failed['"],\s*\{[\s\S]*?error:\s*['"]no-api-key['"]/);
  assert.match(BATCH, /send\(['"]done['"],\s*\{\s*done:\s*0/);
});

test('SWAP-09 · No leftover legacy hint "β chưa land" (α bootstrap string purged)', () => {
  assert.doesNotMatch(SINGLE, /β chưa land/);
  assert.doesNotMatch(BATCH, /β chưa land/);
});

test('SWAP-10 · New hint text points STAFF+ to /settings/enrichment-providers', () => {
  assert.match(SINGLE, /\/settings\/enrichment-providers/);
  assert.match(BATCH, /\/settings\/enrichment-providers/);
});

test('SWAP-11 · SINGLE route surfaces code:"ENRICHMENT_KEY_UNAVAILABLE" (β error contract)', () => {
  assert.match(SINGLE, /code:\s*['"]ENRICHMENT_KEY_UNAVAILABLE['"]/);
});

test('SWAP-12 · Header comment identifies γ · D386 · post-α SWAP', () => {
  assert.match(SINGLE, /K-TRAFFIC-V2-γ.*D386.*post-α SWAP/);
  assert.match(BATCH, /K-TRAFFIC-V2-γ.*D386.*post-α SWAP/);
});
