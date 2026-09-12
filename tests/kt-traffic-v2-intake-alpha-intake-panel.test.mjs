// K-TRAFFIC-V2-INTAKE-α · IntakePanel structural + no-auto-run guards.
// AMENDMENT_α §OVERRIDE-B + §OVERRIDE-D + §OVERRIDE-J #16:
//   - IntakePanel.tsx exists at route-scoped sibling.
//   - Owns setProgress / setRunning / abortRef.current (moved out of wrapper).
//   - Wrapper stays ≤80 LOC and free of those tokens (TAR-01 + TAR-07 preserved).
//   - Queue is NOT started from any useEffect (no auto-run on mount / prop change).
//   - No POST fallback to /api/traffic-batches (Option 2 deleted per §OVERRIDE-C).
//   - Imports fetchQueue + parseDomains from nhà chung + OfferPicker from nhà chung.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const INTAKE_PATH = join(ROOT, 'src', 'app', '(dash)', 'traffic-analysis', '_components', 'IntakePanel.tsx');
const WRAPPER_PATH = join(ROOT, 'src', 'app', '(dash)', 'traffic-analysis', 'TrafficAnalysisClient.tsx');

test('IP-01 · IntakePanel.tsx exists at route-scoped sibling location', () => {
  assert.ok(existsSync(INTAKE_PATH));
});

test('IP-02 · IntakePanel owns queue state (setProgress · setRunning · setRows · abortRef.current)', () => {
  const src = readFileSync(INTAKE_PATH, 'utf8');
  assert.match(src, /setProgress\(/);
  assert.match(src, /setRunning\(/);
  assert.match(src, /setRows\(/);
  assert.match(src, /abortRef\.current/);
});

test('IP-03 · wrapper stays ≤80 LOC (TAR-01 preserved) and free of moved tokens (TAR-07 preserved)', () => {
  const src = readFileSync(WRAPPER_PATH, 'utf8');
  const lines = src.split('\n').length;
  assert.ok(lines <= 80, `wrapper expected ≤80 LOC, got ${lines}`);
  assert.doesNotMatch(src, /setProgress\(/);
  assert.doesNotMatch(src, /setLogs\(/);
  assert.doesNotMatch(src, /abortRef\.current/);
});

test('IP-04 · IntakePanel exports IntakePanelProps with initialDomains + onSingleDomain', () => {
  const src = readFileSync(INTAKE_PATH, 'utf8');
  assert.match(src, /export\s+(?:type|interface)\s+IntakePanelProps/);
  assert.match(src, /initialDomains:\s*string\[\]/);
  assert.match(src, /onSingleDomain:\s*\(domain:\s*string\)\s*=>\s*void/);
});

test('IP-05 · runQueue / fetchQueue not invoked from any useEffect (no auto-run on mount or prop change)', () => {
  const src = readFileSync(INTAKE_PATH, 'utf8');
  const effects = src.match(/useEffect\(\s*\([^)]*\)\s*=>\s*\{[\s\S]*?\},\s*\[[^\]]*\]\s*\)/g) ?? [];
  assert.ok(effects.length >= 1, 'at least one useEffect exists (pristine sync)');
  for (const effect of effects) {
    assert.doesNotMatch(effect, /runQueue\s*\(/);
    assert.doesNotMatch(effect, /fetchQueue\s*\(/);
  }
});

test('IP-06 · runQueue starts only from user click (onClick handler on button)', () => {
  const src = readFileSync(INTAKE_PATH, 'utf8');
  assert.match(src, /onClick=\{runQueue\}/);
});

test('IP-07 · no POST fallback to /api/traffic-batches in IntakePanel (Option 2 deleted per §OVERRIDE-C)', () => {
  const src = readFileSync(INTAKE_PATH, 'utf8');
  assert.doesNotMatch(src, /\/api\/traffic-batches/);
  assert.doesNotMatch(src, /method:\s*['"]POST['"]/);
});

test('IP-08 · IntakePanel imports OfferPicker + fetchQueue + parseDomains from nhà chung (D148 THỪA KẾ)', () => {
  const src = readFileSync(INTAKE_PATH, 'utf8');
  assert.match(src, /from\s*['"]@\/components\/pickers\/OfferPicker['"]/);
  assert.match(src, /from\s*['"]@\/lib\/traffic-intake\/fetch-queue\.mjs['"]/);
  assert.match(src, /from\s*['"]@\/lib\/traffic-intake\/parse-domains\.mjs['"]/);
});

test('IP-09 · fetch URL drops ?providerId query (endpoint hardcodes) per §OVERRIDE-D', () => {
  const src = readFileSync(INTAKE_PATH, 'utf8');
  assert.match(src, /\/api\/enrich\/\$\{encodeURIComponent\(d\)\}/);
  assert.doesNotMatch(src, /providerId=/);
});

test('IP-10 · queue is awaited via fetchQueue with rpsCap 5 default (§OVERRIDE-E)', () => {
  const src = readFileSync(INTAKE_PATH, 'utf8');
  assert.match(src, /fetchQueue<EnrichBody>/);
  assert.match(src, /rpsCap:\s*5/);
});

test('IP-11 · Abort button visible only while running · onClick calls abortRef.current.abort', () => {
  const src = readFileSync(INTAKE_PATH, 'utf8');
  assert.match(src, /abortRef\.current\?\.abort\(\)/);
  assert.match(src, /\{running\s*&&\s*\(\s*<button/);
});
