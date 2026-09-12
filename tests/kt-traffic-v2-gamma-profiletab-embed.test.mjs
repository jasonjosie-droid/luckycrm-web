// K-TRAFFIC-V2-γ · ProfileTab embed source-truth guard.
// Verify stub "Fetch from Tools" gone · DomainEnrichmentPanelServer import + JSX · writeBack shape · RESEARCH_SOURCES const removed.
// Assertion target ≥ 6 (§5 test table row 7).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'ProfileTab.tsx'), 'utf8');

test('PT-01 · Stub "Fetch from Tools" button removed', () => {
  assert.doesNotMatch(SRC, /Fetch from Tools/);
});

test('PT-02 · Stub `<button disabled>Apply</button>` gone', () => {
  assert.doesNotMatch(SRC, /<button[^>]*disabled[^>]*>\s*Apply\s*<\/button>/);
});

test('PT-03 · RESEARCH_SOURCES const removed (no consumer post-stub)', () => {
  assert.doesNotMatch(SRC, /RESEARCH_SOURCES/);
});

test('PT-04 · Imports DomainEnrichmentPanelServer from panel.server (D275 · D148)', () => {
  assert.match(SRC, /import\s*\{\s*DomainEnrichmentPanelServer\s*\}\s*from\s*['"]@\/components\/enrichment\/panel\.server['"]/);
});

test('PT-05 · Panel embedded with mode="profile-compact-2-cards"', () => {
  assert.match(SRC, /mode="profile-compact-2-cards"/);
});

test('PT-06 · writeBack prop carries offerId + applyToNullOnly literal true (D387 lock)', () => {
  assert.match(SRC, /writeBack=\{\{\s*offerId:\s*offer\.id,\s*applyToNullOnly:\s*true\s*\}\}/);
});

test('PT-07 · domain prop prop-drilled from offer.landingDomain (fallback empty string)', () => {
  assert.match(SRC, /domain=\{offer\.landingDomain\s*\?\?\s*['"]{2}\}/);
});

test('PT-08 · ProfileForm still rendered (preserved from pre-γ)', () => {
  assert.match(SRC, /<ProfileForm/);
});

test('PT-09 · Header comment cites K-TRAFFIC-V2-γ + D148 + D387', () => {
  assert.match(SRC, /K-TRAFFIC-V2-γ/);
  assert.match(SRC, /D148/);
  assert.match(SRC, /D387/);
});
