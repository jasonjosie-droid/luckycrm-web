// K-MONEY-GRAIN kỳ 4 · δ · S8 AI panel + registry + endpoint · static source-truth.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_PROVIDERS,
  AI_SCOPES,
  AI_EFFORTS,
  defaultProvider,
  providerById,
  isValidEffort,
  isValidScopeId,
} from '../src/lib/analytics-hub/ai-providers.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const ai = read('src/components/analytics-hub/AiPanel.tsx');
const route = read('src/app/api/analytics-hub/ai-ask/route.ts');

test('registry · at least 8 providers minted · Claude Sonnet 5 default first', () => {
  assert.ok(AI_PROVIDERS.length >= 8, `got ${AI_PROVIDERS.length}`);
  const first = defaultProvider();
  assert.equal(first.id, 'claude-sonnet-5');
  assert.equal(first.isDefault, true);
});

test('registry · 4 effort tiers (low/med/high/max) · scopes 4 chips (ky/kmuc/offer/cid)', () => {
  assert.deepEqual([...AI_EFFORTS], ['low', 'med', 'high', 'max']);
  assert.deepEqual(AI_SCOPES.map((s) => s.id), ['ky', 'kmuc', 'offer', 'cid']);
  assert.equal(AI_SCOPES.find((s) => s.id === 'ky').needsSubPicker, false);
  assert.equal(AI_SCOPES.find((s) => s.id === 'offer').needsSubPicker, true);
});

test('registry · providerById + validators', () => {
  assert.equal(providerById('claude-sonnet-5').wire, 'claude');
  assert.equal(providerById('nope'), null);
  assert.equal(isValidEffort('med'), true);
  assert.equal(isValidEffort('extreme'), false);
  assert.equal(isValidScopeId('cid'), true);
  assert.equal(isValidScopeId('galaxy'), false);
});

test('AiPanel · client component ("use client" directive at top)', () => {
  assert.ok(ai.startsWith("'use client'"));
});

test('AiPanel · renders effort radio + scope select + warning chip + DEMO watermark class', () => {
  assert.match(ai, /Nỗ lực/);
  assert.match(ai, /Lát cắt/);
  assert.match(ai, /Câu hỏi có thể chứa dữ liệu nhạy cảm/);
  assert.match(ai, /ahub-ai-demo-watermark/);
});

test('AiPanel · POST to /api/analytics-hub/ai-ask by default', () => {
  assert.match(ai, /\/api\/analytics-hub\/ai-ask/);
});

test('AiPanel · textarea maxLength 4000 · matches route manual ceiling', () => {
  assert.match(ai, /maxLength=\{4000\}/);
  assert.match(route, /prompt\.length > 4000/);
});

test('ai-ask route · Founder+ gate + zod validation + hardened system prompt fingerprint', () => {
  assert.match(route, /checkApiRole\('FOUNDER'\)/);
  assert.match(route, /HARDENED_SYSTEM_PROMPT/);
  assert.match(route, /systemPromptFingerprint/);
  assert.match(route, /maskContextForScope/);
});

test('ai-ask route · demo:true flag returned for UI watermark rendering', () => {
  assert.match(route, /demo: true/);
});
