// K-ADS-SCANNER-UX-EXTRACT · CP-2 helper — read + concat the ads-scanner surface.
//
// After the monolith split, `AdsScannerClient.tsx` is only the container. JSX blocks
// that used to live there now live in `_components/*.tsx` and the two extracted
// generic components under `src/components/`. Tests that grep "AdsScanner has X"
// must read the concatenated surface, else they fail-for-refactor when their
// intent is preserved.
//
// D315 vế 4 (shared META UNION): whenever the ads-scanner surface splits or
// rearranges files, this helper is the single source of truth for tests.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');

function walkTsx(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walkTsx(p));
    else if (/\.(tsx|ts)$/.test(name)) out.push(p);
  }
  return out;
}

/**
 * Read + concat AdsScannerClient.tsx + every file under `_components/` +
 * the two OUTBOUND extracts (src/components/preview/AdPreviewCell.tsx ·
 * src/components/filter-chips/StatusChipRow.tsx).
 *
 * Return a single string suitable for /regex/ grep assertions.
 */
export function readAdsScannerSurface() {
  const scannerDir = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner');
  const files = [
    join(scannerDir, 'AdsScannerClient.tsx'),
    join(scannerDir, 'page.tsx'),
    ...walkTsx(join(scannerDir, '_components')),
    join(ROOT, 'src', 'components', 'preview', 'AdPreviewCell.tsx'),
    join(ROOT, 'src', 'components', 'filter-chips', 'StatusChipRow.tsx'),
  ];
  return files.map((p) => `// ==== ${p} ====\n` + readFileSync(p, 'utf8')).join('\n\n');
}

/**
 * Just the container (for tests that specifically need to verify container-scoped
 * behavior — LEVEL_SLUG import, deleteAll confirm block, state hooks).
 */
export function readAdsScannerContainer() {
  return readFileSync(
    join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', 'AdsScannerClient.tsx'),
    'utf8',
  );
}
