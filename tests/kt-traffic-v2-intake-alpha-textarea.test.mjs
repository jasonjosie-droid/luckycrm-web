// K-TRAFFIC-V2-INTAKE-α · textarea + parseDomains helper behavior.
// AMENDMENT_α §OVERRIDE-D + §OVERRIDE-I: case-preserve, invalid rejects, punycode, long-domain guard.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDomains, isValidDomain } from '../src/lib/traffic-intake/parse-domains.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const INTAKE = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'traffic-analysis', '_components', 'IntakePanel.tsx'), 'utf8');

test('TX-01 · isValidDomain accepts standard forms', () => {
  assert.equal(isValidDomain('example.com'), true);
  assert.equal(isValidDomain('sub.example.com'), true);
  assert.equal(isValidDomain('a-b.example.co'), true);
  assert.equal(isValidDomain('xn--fiqs8s.com'), true);
});

test('TX-02 · isValidDomain rejects malformed inputs', () => {
  assert.equal(isValidDomain(''), false);
  assert.equal(isValidDomain('..'), false);
  assert.equal(isValidDomain('foo.'), false);
  assert.equal(isValidDomain('.com'), false);
  assert.equal(isValidDomain('-foo.com'), false);
  assert.equal(isValidDomain('foo bar.com'), false);
  assert.equal(isValidDomain('javascript:evil.com'), false);
});

test('TX-03 · isValidDomain rejects domains longer than 253 chars', () => {
  const label = 'a'.repeat(60);
  const tooLong = `${label}.${label}.${label}.${label}.${label}.com`;
  assert.ok(tooLong.length > 253);
  assert.equal(isValidDomain(tooLong), false);
});

test('TX-04 · parseDomains dedups by lowercase KEY, preserves first-seen casing', () => {
  const out = parseDomains('Example.com\nexample.com\nEXAMPLE.COM');
  assert.deepEqual(out, ['Example.com']);
});

test('TX-05 · parseDomains trims whitespace and drops empty lines', () => {
  const out = parseDomains('  a.com  \n\n b.com\n   \n');
  assert.deepEqual(out, ['a.com', 'b.com']);
});

test('TX-06 · parseDomains filters invalid entries silently', () => {
  const out = parseDomains('a.com\nnotadomain\nfoo bar.com\nc.com');
  assert.deepEqual(out, ['a.com', 'c.com']);
});

test('TX-07 · parseDomains splits on both newlines and commas', () => {
  const out = parseDomains('a.com,b.com\nc.com');
  assert.deepEqual(out, ['a.com', 'b.com', 'c.com']);
});

test('TX-08 · parseDomains returns [] for empty / non-string inputs', () => {
  assert.deepEqual(parseDomains(''), []);
  assert.deepEqual(parseDomains('   \n\n'), []);
  // @ts-expect-error runtime robustness
  assert.deepEqual(parseDomains(null), []);
  // @ts-expect-error runtime robustness
  assert.deepEqual(parseDomains(undefined), []);
});

test('TX-09 · parseDomains preserves order of first appearance across dedup', () => {
  const out = parseDomains('b.com\na.com\nB.COM\nc.com\nA.com');
  assert.deepEqual(out, ['b.com', 'a.com', 'c.com']);
});

test('TX-10 · IntakePanel wires textarea state from parseDomains + initialDomains prop', () => {
  assert.match(INTAKE, /parseDomains/);
  assert.match(INTAKE, /initialDomains\.join\(['"]\\n['"]\)/);
  assert.match(INTAKE, /useState<string>\(initialJoined\)/);
});

test('TX-11 · IntakePanel textarea onChange marks state non-pristine', () => {
  assert.match(INTAKE, /setPristine\(false\)/);
});

test('TX-12 · isValidDomain accepts trailing/leading whitespace via trim', () => {
  assert.equal(isValidDomain('  example.com  '), true);
  assert.equal(isValidDomain('\texample.com\n'), true);
});
