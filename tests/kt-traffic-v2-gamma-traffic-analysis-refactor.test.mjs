// K-TRAFFIC-V2-γ · TrafficAnalysisClient refactor guard.
// LOC ≤ 80 · import panel present · inline StatusBadge/TrendBadge gone · batch CRUD preserved.
// Assertion target ≥ 6 (§5 test table row 8).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'traffic-analysis', 'TrafficAnalysisClient.tsx'), 'utf8');

test('TAR-01 · LOC ≤ 80 (spec §3.8 ceiling · thin wrapper)', () => {
  const lines = SRC.split('\n').length;
  assert.ok(lines <= 80, `expected ≤ 80 lines, got ${lines}`);
});

test('TAR-02 · Imports DomainEnrichmentPanel from panel.client.tsx (D275 client cửa · D148 THỪA KẾ)', () => {
  assert.match(SRC, /import\s*\{\s*DomainEnrichmentPanel\s*\}\s*from\s*['"]@\/components\/enrichment\/panel\.client['"]/);
});

test('TAR-03 · Inline StatusBadge/TrendBadge definitions removed (moved to panel)', () => {
  assert.doesNotMatch(SRC, /function StatusBadge\b/);
  assert.doesNotMatch(SRC, /const StatusBadge\b/);
  assert.doesNotMatch(SRC, /function TrendBadge\b/);
  assert.doesNotMatch(SRC, /const TrendBadge\b/);
});

test('TAR-04 · Batch CRUD fetch preserved (list batches from /api/traffic-batches)', () => {
  assert.match(SRC, /fetch\(['"]\/api\/traffic-batches['"]/);
});

test('TAR-05 · No direct import of @/lib/enrich/* — enrichment delegated to panel', () => {
  assert.doesNotMatch(SRC, /from\s*['"]@\/lib\/enrich\//);
});

test('TAR-06 · Panel embed uses mode="traffic-full"', () => {
  assert.match(SRC, /mode="traffic-full"/);
});

test('TAR-07 · No inline SSE parse (progress + logs + abortRef removed)', () => {
  assert.doesNotMatch(SRC, /abortRef\.current/);
  assert.doesNotMatch(SRC, /new EventSource\(/);
  assert.doesNotMatch(SRC, /setLogs\(/);
  assert.doesNotMatch(SRC, /setProgress\(/);
});

test('TAR-08 · Header comment cites γ + D148 THỪA KẾ + D387', () => {
  assert.match(SRC, /K-TRAFFIC-V2-γ/);
  assert.match(SRC, /D148/);
  assert.match(SRC, /D387/);
});
