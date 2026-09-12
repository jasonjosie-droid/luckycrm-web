// K-TRAFFIC-V2-HF-γ-01 · Wire fix Route 1 · probe route + panel self-fetch + TrafficAnalysisClient drop.
// Source-truth: probe response extends with keyLast4 · panel.client probes on mount when hasActiveKey undefined.
// Assertion target ≥ 8.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const PROBE = readFileSync(join(ROOT, 'src', 'app', 'api', 'enrichment', 'keys', 'probe', 'route.ts'), 'utf8');
const CLIENT = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'panel.client.tsx'), 'utf8');
const TA_CLIENT = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'traffic-analysis', 'TrafficAnalysisClient.tsx'), 'utf8');

test('γ-01-01 · probe route imports keyPreview helper (β-landed reuse · D386)', () => {
  assert.match(PROBE, /import\s+\{[^}]*keyPreview[^}]*\}\s+from\s+['"]@\/lib\/enrichment\/key-encryptor['"]/);
});

test('γ-01-02 · probe route defines computeKeyLast4 helper deriving from keyPreview', () => {
  assert.match(PROBE, /function\s+computeKeyLast4\s*\(/);
  assert.match(PROBE, /keyPreview\(/);
  assert.match(PROBE, /\.slice\(-4\)/);
});

test('γ-01-03 · personal branch selects keyEnc + returns keyLast4', () => {
  // Prisma select on personal query includes keyEnc.
  assert.match(PROBE, /findFirst\(\{\s*where:\s*\{\s*ownerUserId:[\s\S]*?select:\s*\{[^}]*keyEnc:\s*true/);
  // Response body carries keyLast4 on personal branch.
  assert.match(PROBE, /source:\s*['"]personal['"][\s\S]*?keyLast4:\s*computeKeyLast4\(personal\.keyEnc\)/);
});

test('γ-01-04 · delegated branch selects keyEnc + returns keyLast4', () => {
  assert.match(PROBE, /enrichmentProviderKey:\s*\{\s*select:\s*\{[^}]*keyEnc:\s*true/);
  assert.match(PROBE, /source:\s*['"]delegated['"][\s\S]*?keyLast4:\s*computeKeyLast4\(grant\.enrichmentProviderKey\.keyEnc\)/);
});

test('γ-01-05 · D386 no-env-fallback intact (grep must be 0)', () => {
  // process.env read for enrichment key value CẤM in probe/route.ts.
  assert.doesNotMatch(PROBE, /process\.env\.(SITEDATA_GOANY_API_KEY|GOANYAPI_API_KEY)/);
});

test('γ-01-06 · panel.client hasActiveKey prop is OPTIONAL (undefined ⇒ self-probe)', () => {
  assert.match(CLIENT, /hasActiveKey\?:\s*boolean/);
});

test('γ-01-07 · panel.client self-fetches /api/enrichment/keys/probe on mount when hasActiveKey undefined', () => {
  assert.match(CLIENT, /fetch\(`\/api\/enrichment\/keys\/probe\?provider=/);
  // Guard: only when propHasKey === undefined ⇒ fetch fires.
  assert.match(CLIENT, /propHasKey\s*===?\s*undefined/);
});

test('γ-01-08 · TrafficAnalysisClient no longer hardcodes hasActiveKey', () => {
  // Old hardcoded prop shape gone.
  assert.doesNotMatch(TA_CLIENT, /<DomainEnrichmentPanel[^>]*hasActiveKey(\s|>|=|\/)/);
});

test('γ-01-09 · probe route response keyLast4 field is optional (backward-compat with β consumers)', () => {
  // Field appears ONLY on `available: true` branches — not on the `available: false` fallback.
  const fallbackBlock = PROBE.match(/return NextResponse\.json\(\{\s*ok:\s*true,\s*available:\s*false[\s\S]*?\}\)/);
  assert.ok(fallbackBlock, 'available:false branch must exist');
  assert.doesNotMatch(fallbackBlock[0], /keyLast4/);
});

test('γ-01-10 · panel.client renders keyLast4 in header when hasActiveKey resolved (post-probe)', () => {
  assert.match(CLIENT, /key\s+••••\{keyLast4\s*\?\?\s*['"]\?\?\?\?['"]\}/);
});
