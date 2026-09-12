// K-TRAFFIC-V2-γ · register-link.ts source-truth guard.
// Thin wrapper — verify import path + null/empty guards + try/catch.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'register-link.ts'), 'utf8');

test('RL-01 · Imports registerLinkFor from parsers/affiliate-network (single source · D387)', () => {
  assert.match(SRC, /import\s*\{\s*registerLinkFor\s+as\s+_registerLinkFor\s*\}\s*from\s*['"]@\/lib\/parsers\/affiliate-network['"]/);
});

test('RL-02 · getRegisterLink exported · (network|null, domain) → string', () => {
  assert.match(SRC, /export function getRegisterLink\(network:\s*string\s*\|\s*null,\s*domain:\s*string\):\s*string/);
});

test('RL-03 · Null-network or empty-domain returns empty string', () => {
  assert.match(SRC, /if\s*\(!network\s*\|\|\s*!domain\)\s*return\s*['"]{2}/);
});

test('RL-04 · Wrapped in try/catch — returns "" on throw (never rethrow)', () => {
  assert.match(SRC, /try\s*\{[\s\S]*?_registerLinkFor\(network,\s*domain\)[\s\S]*?\}\s*catch/);
});
