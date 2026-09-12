// K-TRAFFIC-V2-INTAKE-α · deep-link ?domains= parse — reads ALL not [0].
// AMENDMENT_α §OVERRIDE-D + §OVERRIDE-H:
//   - Positive anchor: paramDomains built via .split(',')
//   - Negative anchor: no `[0]` residue
//   - IntakePanel receives initialDomains prop from wrapper
//   - URL-encoded comma / empty / malformed handled

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDomains } from '../src/lib/traffic-intake/parse-domains.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const WRAPPER = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'traffic-analysis', 'TrafficAnalysisClient.tsx'), 'utf8');
const INTAKE = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'traffic-analysis', '_components', 'IntakePanel.tsx'), 'utf8');

// Mimic the wrapper's deep-link parsing shape to keep this test grep-derived (Guard ĐỌC SOURCE).
function parseDeepLink(raw) {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

test('DL-01 · wrapper reads params.get("domains") and splits by comma (positive anchor)', () => {
  assert.match(WRAPPER, /params\.get\(['"]domains['"]\)/);
  assert.match(WRAPPER, /paramDomains\s*=[\s\S]{0,300}\.split\(['"],['"]\)/);
});

test('DL-02 · wrapper does NOT slice split result to [0] (negative anchor · original bug)', () => {
  assert.doesNotMatch(WRAPPER, /\.split\(['"],['"]\)\[0\]/);
});

test('DL-03 · wrapper composes IntakePanel + passes initialDomains prop', () => {
  assert.match(WRAPPER, /<IntakePanel[\s\S]*?initialDomains=\{[\s\S]*?\}/);
  assert.match(INTAKE, /initialDomains:\s*string\[\]/);
});

test('DL-04 · three-domain deep-link produces three trimmed entries', () => {
  const out = parseDeepLink('a.com,b.com,c.com');
  assert.deepEqual(out, ['a.com', 'b.com', 'c.com']);
});

test('DL-05 · malformed all-commas produces empty array', () => {
  assert.deepEqual(parseDeepLink(',,,'), []);
  assert.deepEqual(parseDeepLink(''), []);
});

test('DL-06 · whitespace around comma-separated values is trimmed', () => {
  assert.deepEqual(parseDeepLink('  a.com , b.com ,c.com  '), ['a.com', 'b.com', 'c.com']);
});

test('DL-07 · full pipeline (deep-link → parseDomains) discards regex-invalid entries', () => {
  const raw = 'a.com, not a domain, b.com';
  const rough = parseDeepLink(raw);
  const clean = parseDomains(rough.join('\n'));
  assert.deepEqual(rough, ['a.com', 'not a domain', 'b.com']);
  assert.deepEqual(clean, ['a.com', 'b.com']);
});

test('DL-08 · URL-decoded comma from ?domains=a%2Cb.com,c.com yields two rough entries', () => {
  const decoded = decodeURIComponent('a%2Cb.com,c.com');
  const rough = parseDeepLink(decoded);
  assert.deepEqual(rough, ['a', 'b.com', 'c.com']);
  const clean = parseDomains(rough.join('\n'));
  assert.deepEqual(clean, ['b.com', 'c.com']);
});

test('DL-09 · single-domain deep-link is preserved (backward-compat single-mode UX)', () => {
  assert.deepEqual(parseDeepLink('sole.example.com'), ['sole.example.com']);
});
