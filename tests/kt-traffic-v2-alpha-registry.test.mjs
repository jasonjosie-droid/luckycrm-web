// K-TRAFFIC-V2-α · T2 · registry.ts source-truth + providers.mjs runtime guard.
//
// Hybrid: registry.ts is .ts (source-truth read); providers.mjs is runtime-importable.
// Assertions: sidecar membership · frozen array · guard rejects unknown · getProvider structure.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENRICHMENT_PROVIDERS, isEnrichmentProvider } from '../src/lib/enrich/providers.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const REGISTRY_SRC = readFileSync(join(ROOT, 'src', 'lib', 'enrich', 'registry.ts'), 'utf8');

test('T2-01 · ENRICHMENT_PROVIDERS runtime = [sitedata-goany] exact', () => {
  assert.deepStrictEqual([...ENRICHMENT_PROVIDERS], ['sitedata-goany']);
});

test('T2-02 · ENRICHMENT_PROVIDERS frozen (mutation throws in strict mode / no-op silently)', () => {
  const before = ENRICHMENT_PROVIDERS.length;
  assert.strictEqual(Object.isFrozen(ENRICHMENT_PROVIDERS), true);
  assert.strictEqual(ENRICHMENT_PROVIDERS.length, before);
});

test('T2-03 · isEnrichmentProvider("sitedata-goany") === true', () => {
  assert.strictEqual(isEnrichmentProvider('sitedata-goany'), true);
});

test('T2-04 · isEnrichmentProvider rejects legacy similarweb-free (D389)', () => {
  assert.strictEqual(isEnrichmentProvider('similarweb-free'), false);
});

test('T2-05 · isEnrichmentProvider rejects empty string + null + undefined + number', () => {
  assert.strictEqual(isEnrichmentProvider(''), false);
  assert.strictEqual(isEnrichmentProvider(null), false);
  assert.strictEqual(isEnrichmentProvider(undefined), false);
  assert.strictEqual(isEnrichmentProvider(42), false);
});

test('T2-06 · isEnrichmentProvider case-sensitive (SITEDATA-GOANY rejected)', () => {
  assert.strictEqual(isEnrichmentProvider('SITEDATA-GOANY'), false);
  assert.strictEqual(isEnrichmentProvider('Sitedata-Goany'), false);
});

test('T2-07 · registry.ts exports getProvider function', () => {
  assert.match(REGISTRY_SRC, /export function getProvider\(id:\s*string\):\s*TrafficProvider/);
});

test('T2-08 · registry.ts REGISTRY object is Object.freeze with sitedata-goany entry', () => {
  assert.match(REGISTRY_SRC, /Object\.freeze\(\{[\s\S]*?'sitedata-goany':\s*sitedataGoany/);
});

test('T2-09 · getProvider throws unknown-provider:<id> for invalid ids', () => {
  assert.match(REGISTRY_SRC, /throw new Error\(`unknown-provider:\$\{id\}`\)/);
});

test('T2-10 · registry.ts exports listProviderIds returning readonly EnrichmentProviderId array', () => {
  assert.match(REGISTRY_SRC, /export function listProviderIds\(\):\s*readonly EnrichmentProviderId\[\]/);
});

test('T2-11 · registry.ts sole provider import is sitedataGoany from providers/sitedata-goany (open-closed evidence)', () => {
  const importLines = [...REGISTRY_SRC.matchAll(/import\s*\{[^}]*\}\s*from\s*['"]\.\/providers\/[^'"]+['"]/g)];
  assert.strictEqual(importLines.length, 1, 'registry.ts must import exactly 1 provider (open-closed)');
  assert.match(importLines[0][0], /sitedataGoany.*sitedata-goany/);
});

test('T2-12 · providers.mjs + providers.d.mts sidecar (luật 8e · CẤM providers.ts trùng basename)', () => {
  const enrichDir = join(ROOT, 'src', 'lib', 'enrich');
  const listing = readFileSync(join(enrichDir, 'providers.mjs'), 'utf8');
  assert.match(listing, /export const ENRICHMENT_PROVIDERS/);
  const dts = readFileSync(join(enrichDir, 'providers.d.mts'), 'utf8');
  assert.match(dts, /export declare const ENRICHMENT_PROVIDERS/);
  assert.throws(() => readFileSync(join(enrichDir, 'providers.ts'), 'utf8'), /ENOENT/);
});
