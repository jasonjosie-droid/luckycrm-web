// K-ADS-SCANNER-HF-β · CP-1 · D366 partial-supersede.
//
// The HF-α copy toast never appeared on click for scrolled users: the Provider
// wrapped children in a positioned <div> so the toast's `absolute bottom-4`
// anchored to the bottom of the (tall) main body rather than the viewport.
// D366 partial-supersedes D364's anchor GUARD and Ⓜ7a's Provider wrapper —
// this test locks in the three surface changes that make the fix stick.
//
// Grep-based per Ⓜ3 · Node-mjs source-truth (no RTL DOM render).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const TOAST = join(ROOT, 'src', 'components', 'toast', 'InlineToast.tsx');

const src = readFileSync(TOAST, 'utf8');

test('D366 · β11 fix locks the three anchor + timing + wrapper changes together', () => {
  // (1) TOAST_STATIC_CLASSES carries `fixed bottom-4 left-1/2` verbatim.
  assert.match(
    src,
    /TOAST_STATIC_CLASSES\s*=\s*[\s\S]*?fixed\s+bottom-4\s+left-1\/2/,
    'TOAST_STATIC_CLASSES must include `fixed bottom-4 left-1/2` (viewport-fixed bottom-center)',
  );

  // (2) The Ⓜ7a Provider wrapper `<div style={{ position: 'relative' }}>` is gone.
  assert.doesNotMatch(
    src,
    /style=\{\{\s*position:\s*'relative'\s*\}\}/,
    'Provider wrapper div dropped (Ⓜ7a partial-revert · D366)',
  );

  // (3) setTimeout dismiss is 1500 ms (matches Jason 06/09 ca 13 spec).
  assert.match(
    src,
    /setTimeout\([\s\S]+?,\s*1500\s*\)/,
    'auto-dismiss timer is 1500 ms (D366 SPEC partial-supersede)',
  );
});
