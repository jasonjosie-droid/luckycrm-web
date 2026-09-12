// K-TRAFFIC-V2-γ · panel.server.tsx source-truth guard.
// Verify D275 server-cửa · resolveEnrichmentKey wire · no raw-key leak · empty-domain fallback.
// Assertion target ≥ 8 (§5 test table row 4).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'panel.server.tsx'), 'utf8');

test('PS-01 · First-line "import \'server-only\'" declared (D275 server-cửa · nhà chung §5)', () => {
  assert.match(SRC, /import\s+['"]server-only['"];/);
});

test('PS-02 · Exports DomainEnrichmentPanelServer async · returns Promise<ReactElement>', () => {
  // React 19 removed the global JSX namespace — γ uses `ReactElement` from 'react' instead.
  assert.match(SRC, /export async function DomainEnrichmentPanelServer\(/);
  assert.match(SRC, /:\s*Promise<ReactElement>/);
  assert.match(SRC, /import type\s*\{\s*ReactElement\s*\}\s*from\s*['"]react['"]/);
});

test('PS-03 · Imports resolveEnrichmentKey + MissingEnrichmentKeyError from β', () => {
  assert.match(SRC, /import\s*\{\s*resolveEnrichmentKey,\s*MissingEnrichmentKeyError\s*\}\s*from\s*['"]@\/lib\/enrichment\/key-resolver['"]/);
});

test('PS-04 · Calls resolveEnrichmentKey({userId, role}, providerId) positional (landed β signature)', () => {
  assert.match(SRC, /resolveEnrichmentKey\(\s*\{\s*userId:\s*session\.sub,\s*role:\s*session\.role\s*\},\s*providerId,?\s*\)/);
});

test('PS-05 · MissingEnrichmentKeyError → "no-key" branch renders /settings/enrichment-providers link', () => {
  assert.match(SRC, /instanceof\s+MissingEnrichmentKeyError/);
  assert.match(SRC, /['"]no-key['"]/);
  assert.match(SRC, /\/settings\/enrichment-providers/);
});

test('PS-06 · Empty domain → early fallback ("Chưa có landing domain")', () => {
  assert.match(SRC, /Chưa có landing domain/);
  assert.match(SRC, /!normalizedDomain/);
});

test('PS-07 · providerId hardcoded to "sitedata-goany" (D389 canonical)', () => {
  assert.match(SRC, /providerId:\s*EnrichmentProviderId\s*=\s*['"]sitedata-goany['"]/);
});

test('PS-08 · Raw key NEVER passed to client — only keyLast4 (last 4 char)', () => {
  // Client mount call site must reference keyLast4 (derived), never `resolution.key` on the DomainEnrichmentPanel props.
  assert.match(SRC, /keyLast4=\{keyLast4\}/);
  assert.doesNotMatch(SRC, /<DomainEnrichmentPanel[\s\S]*?keyRaw=/);
  assert.doesNotMatch(SRC, /<DomainEnrichmentPanel[\s\S]*?apiKey=/);
});

test('PS-09 · EnrichmentMode union closed at 2 modes', () => {
  assert.match(SRC, /export type EnrichmentMode\s*=\s*['"]traffic-full['"]\s*\|\s*['"]profile-compact-2-cards['"]/);
});

test('PS-10 · writeBack.applyToNullOnly typed literal true (D387 lock)', () => {
  assert.match(SRC, /applyToNullOnly:\s*true;/);
});

test('PS-11 · Header comment cites D275 + D387 + D148', () => {
  assert.match(SRC, /D275/);
  assert.match(SRC, /D387/);
  assert.match(SRC, /D148/);
});

test('PS-12 · Prisma usage narrowly scoped to AffiliateOffer.findUnique for γ-04 initialEnrichment · no @prisma/client leak', () => {
  // K-TRAFFIC-V2-HF-γ-04: panel.server queries AffiliateOffer stored fields to
  // hydrate initialEnrichment for compact mode (no auto-fetch cost). Direct
  // @prisma/client import stays forbidden (avoids types-in-server-component
  // barrel leak); only the workspace `@/lib/db` client is legal.
  assert.doesNotMatch(SRC, /from\s*['"]@prisma\/client['"]/);
  // If Prisma is imported at all, it MUST be through `@/lib/db` AND used only
  // via `prisma.affiliateOffer.findUnique(...)` — no arbitrary model access.
  if (/from\s*['"]@\/lib\/db['"]/.test(SRC)) {
    assert.match(SRC, /prisma\.affiliateOffer\.findUnique\(/);
    // Grep count: exactly one Prisma call in this file (γ-04 narrow use).
    const prismaCalls = SRC.match(/prisma\.[a-zA-Z]+\./g) ?? [];
    assert.equal(prismaCalls.length, 1, `panel.server has ${prismaCalls.length} prisma.* calls; expected 1 (γ-04 AffiliateOffer.findUnique)`);
  }
});
