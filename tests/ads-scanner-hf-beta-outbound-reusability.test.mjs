// K-ADS-SCANNER-HF-β · CP-8 · OUTBOUND reusability canary (per §3.5 KẾ THỪA).
//
// The block promises three outbound artifacts any future scan-tool clone
// should be able to reuse without touching ads-scanner code:
//   O1 · <AdsScannerFilters> component (D367) — 4-threshold panel with
//        shape-only props
//   O2 · `tabular-nums` CSS pattern (D366) — Sans + tabular-nums for numeric
//        column alignment (drop-in replacement for font-mono column-family)
//   O3 · Role-preflight-gate pattern (D368) — server-computed `probe.canOwn`
//        + server 403 defence-in-depth; client never trusts a self-asserted
//        role literal
//
// Detail assertions live in the per-CP tests already; this file is the
// single-file existence + shape canary MASTER can check for the m4 review.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

test('O1 · AdsScannerFilters exists at the canonical outbound location and exports a typed props contract', () => {
  const filters = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'AdsScannerFilters.tsx');
  assert.equal(existsSync(filters), true, 'AdsScannerFilters.tsx must exist for future scan-tool clones to import');
  const src = readFileSync(filters, 'utf8');
  assert.match(src, /export function AdsScannerFilters/, 'named export AdsScannerFilters');
  assert.match(src, /export type AdsScannerFiltersProps/, 'exported props type (reusable · not module-private)');
});

test('O2 · tabular-nums CSS pattern used in ads-scanner cells (Sans + tabular-nums replaces font-mono column-family)', () => {
  // Sample one cell file that carries date/count columns — the pattern must
  // appear so future clones grep the same pattern.
  const flat = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'AdsFlatView.tsx'), 'utf8');
  assert.match(flat, /className="text-sm tabular-nums"/, 'AdsFlatView cells demonstrate the pattern');
  // And that the styles.ts baseline is 14 (Sans + 14 · not 12 · not font-mono default).
  const styles = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'styles.ts'), 'utf8');
  assert.match(styles, /tableStyle:\s*CSSProperties\s*=\s*\{[^}]*fontSize:\s*14/, 'tableStyle baseline 14 (Sans root)');
});

test('O3 · Role-preflight-gate pattern in place (server canOwn + server 403 defence · no client-asserted role literal)', () => {
  const probe = readFileSync(join(ROOT, 'src', 'app', 'api', 'ai', 'keys', 'probe', 'route.ts'), 'utf8');
  const request = readFileSync(join(ROOT, 'src', 'app', 'api', 'ai', 'keys', 'request', 'route.ts'), 'utf8');
  const modal = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'ExtractAllModal.tsx'), 'utf8');

  assert.match(probe, /const canOwn = canOwnAiKey\(effectiveRoleForOwn\)/, 'probe derives canOwn from server-side canOwnAiKey guard (never client-asserted)');
  assert.match(request, /hasWsRole\(session,\s*'LEADER'\)[\s\S]{0,300}status:\s*403/, 'POST request defence-in-depth 403 for LEADER+');
  assert.match(modal, /probe\.canOwn\s*\?/, 'client preflight branches on server-computed canOwn');
  assert.doesNotMatch(
    modal,
    /(userRole|session\.role)\s*===\s*['"](STAFF|LEADER|FOUNDER|SYSTEM)['"]/,
    'no client-side role literal check — pattern authoritative source of truth is the server',
  );
});
