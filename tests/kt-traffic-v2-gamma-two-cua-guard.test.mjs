// K-TRAFFIC-V2-γ · Two-cửa guard (D275) · client bundle isolation.
// Assertion target ≥ 4 (§5 test table row 9).

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CLIENT = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'panel.client.tsx'), 'utf8');
const SERVER = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'panel.server.tsx'), 'utf8');

test('DCUA-01 · panel.server.tsx has import "server-only" (D275 server-cửa)', () => {
  assert.match(SERVER, /import\s+['"]server-only['"];/);
});

test('DCUA-02 · panel.client.tsx DOES NOT have import "server-only" (kéo Prisma vào bundle client = build fail)', () => {
  // start-of-line anchor: only match actual TS import declaration, not header-comment mention.
  assert.doesNotMatch(CLIENT, /^import\s+['"]server-only['"]/m);
});

test('DCUA-03 · panel.client.tsx DOES NOT import Prisma or db', () => {
  assert.doesNotMatch(CLIENT, /from\s*['"]@\/lib\/db['"]/);
  assert.doesNotMatch(CLIENT, /from\s*['"]@prisma\/client['"]/);
});

test('DCUA-04 · panel.client.tsx has "use client" directive first line', () => {
  assert.match(CLIENT, /^'use client';/m);
});

test('DCUA-05 · panel.server.tsx has NO "use client" directive (server component)', () => {
  assert.doesNotMatch(SERVER, /^'use client';/m);
});

test('DCUA-06 · No barrel index.ts collapses both cửa (D275 nhà chung §5)', () => {
  const barrel = join(ROOT, 'src', 'components', 'enrichment', 'index.ts');
  assert.equal(existsSync(barrel), false, 'D275 forbids barrel index.ts in enrichment/');
});
