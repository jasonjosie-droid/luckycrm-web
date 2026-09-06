// K-ADS-SCANNER-HF-β · CP-8b · no-shadow guard on the D367 port anchor.
//
// Ⓜ6 · PLAN §7.1 prescribed `src/lib/ads-scanner/owner-detect.mjs` +
// `.d.mts` sidecar as NEW files. LKCRM already carried the port at
// `src/lib/detectors/owner.ts` from an earlier D287 block; creating the
// sidecar introduced 6 duplicate exports and tripped kt-k14s3-scanner.
// CP-6 deleted the shadow files, and CP-8b (m4 W1/W3/W4) swapped the two
// stale comment references that survived the physical-file sweep. This
// test locks the state so a future WORKER can't accidentally re-create
// the shadow without a green regression signal.
//
// Ⓜ4 · attribute/context-scoped grep: search .ts/.tsx/.mjs source files
// only (not test fixtures, snapshots, atlas dumps, or docs), and count
// every hit — comments included, so a re-emerging shadow reference
// registers even before it becomes a runtime import.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');
const CODE_EXTS = new Set(['.ts', '.tsx', '.mts', '.mjs', '.d.ts', '.d.mts']);

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (CODE_EXTS.has(extname(entry))) out.push(full);
  }
  return out;
}

test('D367 · no shadow reference to `src/lib/ads-scanner/owner-detect` anywhere in src/**', () => {
  const hits = [];
  for (const f of walk(SRC)) {
    const src = readFileSync(f, 'utf8');
    if (!src.includes('owner-detect')) continue;
    src.split('\n').forEach((line, i) => {
      if (line.includes('owner-detect')) hits.push(`${f.replace(ROOT, '').replace(/\\/g, '/')}:${i + 1}`);
    });
  }
  assert.equal(
    hits.length,
    0,
    `D367 port anchor is src/lib/detectors/owner.ts (Ⓜ6); no shadow owner-detect reference must survive. Hits:\n  ${hits.join('\n  ')}`,
  );
});

test('D367 · canonical port anchor exists at src/lib/detectors/owner.ts', () => {
  const anchor = join(SRC, 'lib', 'detectors', 'owner.ts');
  // readFileSync throws ENOENT if the anchor was moved without updating this
  // guard — the throw itself is the failure signal.
  const src = readFileSync(anchor, 'utf8');
  assert.match(src, /export function detectOwner\b/, 'anchor exposes detectOwner boolean wrapper');
  assert.match(src, /export const DEFAULT_THRESHOLDS\b/, 'anchor exposes DEFAULT_THRESHOLDS');
});
