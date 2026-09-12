// K-TRAFFIC-V2-HF-γ-04 · Compact mode no auto-fetch + AffiliateOffer→EnrichmentRow mapper.
// TS runtime import không khả dụng trong .mjs test runner (khuôn β-encryption) —
// guard invariants via readFileSync + regex. Runtime behavior verified via
// integration test γ-05 post-HF-α landed (RULES_COMMON §3.5).
//
// Assertion target ≥ 10.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const MAPPER_PATH = join(ROOT, 'src', 'lib', 'enrichment', 'offer-enrichment-mapper.ts');
const CLIENT = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'panel.client.tsx'), 'utf8');
const SERVER = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'panel.server.tsx'), 'utf8');
const MAPPER = readFileSync(MAPPER_PATH, 'utf8');

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}
const CLIENT_NC = stripComments(CLIENT);
const SERVER_NC = stripComments(SERVER);
const MAPPER_NC = stripComments(MAPPER);

test('γ-04-01 · mapper file exists at src/lib/enrichment/offer-enrichment-mapper.ts', () => {
  assert.equal(existsSync(MAPPER_PATH), true);
});

test('γ-04-02 · mapper exports mapOfferToEnrichmentRow function', () => {
  assert.match(MAPPER_NC, /export function mapOfferToEnrichmentRow\(/);
});

test('γ-04-03 · mapper is PURE (no db · no fetch · no prisma imports)', () => {
  assert.doesNotMatch(MAPPER_NC, /from\s+['"]@\/lib\/db['"]/);
  assert.doesNotMatch(MAPPER_NC, /prisma\./);
  assert.doesNotMatch(MAPPER_NC, /\bfetch\s*\(/);
});

test('γ-04-04 · mapper signature (domain: string, offer: OfferEnrichmentInput)', () => {
  assert.match(MAPPER_NC, /mapOfferToEnrichmentRow\(\s*domain:\s*string,\s*offer:\s*OfferEnrichmentInput,?\s*\)/);
});

test('γ-04-05 · mapper maps trafficMonthly → enrichment.metrics.monthlyVisits', () => {
  assert.match(MAPPER_NC, /monthlyVisits\s*=\s*offer\.trafficMonthly\s*\?\?\s*null/);
});

test('γ-04-06 · mapper produces NormalizedResult provider "sitedata-goany" (D389 · sole canonical)', () => {
  assert.match(MAPPER_NC, /provider:\s*['"]sitedata-goany['"]/);
});

test('γ-04-07 · mapper defaults trend "Insufficient" · growth 0 · months 0 (safe pre-fetch)', () => {
  assert.match(MAPPER_NC, /trend:\s*\{\s*trend:\s*['"]Insufficient['"],\s*growth:\s*0,\s*months:\s*0\s*\}/);
});

test('γ-04-08 · mapper handles Decimal-like via .toString() (Prisma Decimal shape)', () => {
  assert.match(MAPPER_NC, /toStringOrEmpty/);
  assert.match(MAPPER_NC, /typeof v === ['"]string['"]\s*\?\s*v\s*:\s*v\.toString\(\)/);
});

test('γ-04-09 · panel.server reads AffiliateOffer.findUnique when compact + offerId present', () => {
  assert.match(SERVER_NC, /profile-compact-2-cards['"][\s\S]*?writeBack\?\.offerId/);
  assert.match(SERVER_NC, /prisma\.affiliateOffer\.findUnique\(/);
});

test('γ-04-10 · panel.server select clause covers 6 stored fields (trafficMonthly · affiliateNetwork · payoutTerms · commissionPct · minPay · payoutModel)', () => {
  const selectBlock = SERVER_NC.match(/select:\s*\{[^}]+\}/s);
  assert.ok(selectBlock, 'select clause must exist');
  assert.match(selectBlock[0], /trafficMonthly:\s*true/);
  assert.match(selectBlock[0], /affiliateNetwork:\s*true/);
  assert.match(selectBlock[0], /payoutTerms:\s*true/);
  assert.match(selectBlock[0], /commissionPct:\s*true/);
  assert.match(selectBlock[0], /minPay:\s*true/);
  assert.match(selectBlock[0], /payoutModel:\s*true/);
});

test('γ-04-11 · panel.server passes initialEnrichment prop to DomainEnrichmentPanel', () => {
  assert.match(SERVER_NC, /initialEnrichment=\{initialEnrichment\}/);
});

test('γ-04-12 · panel.client accepts initialEnrichment prop (optional EnrichmentRow)', () => {
  assert.match(CLIENT_NC, /initialEnrichment\?:\s*EnrichmentRow/);
});

test('γ-04-13 · panel.client mounts state=ready when initialEnrichment present (useState initializer)', () => {
  assert.match(CLIENT_NC, /useState<PanelState>\([\s\S]*?initialEnrichment\s*\?\s*\{\s*kind:\s*['"]ready['"],\s*row:\s*initialEnrichment/);
});

test('γ-04-14 · panel.client REMOVED the compact-mode auto-fetch useEffect (no auto-mount fetch)', () => {
  // Old code guard: `if (mode === 'profile-compact-2-cards' && state.kind === 'idle' && hasActiveKey && domain) { void fetchAll(); }`
  assert.doesNotMatch(CLIENT_NC, /profile-compact-2-cards['"]\s*&&\s*state\.kind\s*===\s*['"]idle['"]\s*&&\s*hasActiveKey/);
});
