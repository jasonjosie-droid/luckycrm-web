// K-TRAFFIC-V2-γ · ads-scanner-caller source-truth guard.
// Verify POST body shape (windowDays:45 D390/D392 · format:TEXT · mode:domain) · timeout hard cap ·
// abort handling · empty-domain early return · SSE parse · never-throw contract.
// Assertion target ≥ 10 (§5 test table row 3).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'ads-scanner-caller.ts'), 'utf8');

test('ASC-01 · callAdsScannerFor exported · async · returns AdsScannerCountResult', () => {
  assert.match(SRC, /export async function callAdsScannerFor\(/);
  assert.match(SRC, /:\s*Promise<AdsScannerCountResult>/);
});

test('ASC-02 · AdsScannerCountResult interface exported', () => {
  assert.match(SRC, /export interface AdsScannerCountResult/);
  assert.match(SRC, /advertisers:\s*number/);
  assert.match(SRC, /creatives:\s*number/);
  assert.match(SRC, /error\?:\s*string/);
});

test('ASC-03 · POST /api/ads-scanner/scan called', () => {
  assert.match(SRC, /fetch\(['"]\/api\/ads-scanner\/scan['"]/);
  assert.match(SRC, /method:\s*['"]POST['"]/);
});

test('ASC-04 · Body includes mode:"domain" · targets:[domain] · format:"TEXT"', () => {
  assert.match(SRC, /mode:\s*['"]domain['"]/);
  assert.match(SRC, /targets:\s*\[domain\]/);
  assert.match(SRC, /format:\s*['"]TEXT['"]/);
});

test('ASC-05 · Body includes windowDays: 45 (D390 · D392)', () => {
  assert.match(SRC, /windowDays:\s*45/);
});

test('ASC-06 · Timeout hard cap = 30_000ms (30s)', () => {
  assert.match(SRC, /HARD_TIMEOUT_MS\s*=\s*30_000/);
});

test('ASC-07 · Empty domain early return {error:"empty-domain"}', () => {
  assert.match(SRC, /error:\s*['"]empty-domain['"]/);
  assert.match(SRC, /if\s*\(!domain\s*\|\|\s*!domain\.trim\(\)\)/);
});

test('ASC-08 · AbortSignal chain — external signal wired to controller.abort', () => {
  assert.match(SRC, /signal\.addEventListener\(['"]abort['"]/);
});

test('ASC-09 · Timeout branch → error:"timeout"', () => {
  assert.match(SRC, /error:\s*['"]timeout['"]/);
});

test('ASC-10 · Abort branch → error:"aborted"', () => {
  assert.match(SRC, /error:\s*['"]aborted['"]/);
});

test('ASC-11 · Non-2xx HTTP → error:"HTTP {status}" (never throw)', () => {
  assert.match(SRC, /error:\s*`HTTP \$\{res\.status\}`/);
});

test('ASC-12 · SSE parse: event:enriched → capture advertisers/creatives', () => {
  assert.match(SRC, /ev\s*===\s*['"]enriched['"]/);
  assert.match(SRC, /data\?\.advertisers/);
  assert.match(SRC, /data\?\.creatives/);
});

test('ASC-13 · SSE parse: event:failed surfaces error field', () => {
  assert.match(SRC, /ev\s*===\s*['"]failed['"]/);
  assert.match(SRC, /error:\s*String\(data\?\.error/);
});

test('ASC-14 · No 90-day literal (D390 GUARD)', () => {
  assert.doesNotMatch(SRC, /windowDays:\s*90/);
});

test('ASC-15 · D392 anchor comment present', () => {
  assert.match(SRC, /D392/);
});
