// K-ADS-SCANNER-HF-α · CP-2 · A7 · font consistency guard.
//
// Contract: no ads-scanner or components/** file may declare
// `fontFamily: 'monospace'` inline — mono cells must go through Tailwind's
// `font-mono` utility (Geist Mono stack from tailwind.config.ts:281). Inline
// literal bypass silently falls back to Courier New on Windows.
//
// Additional row-scale invariant: `tableStyle` baseline drops from 13→12 so
// the max-2-fontSize row (12 default · 11 mono) is achievable per spec §5.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const ADS_SCANNER_DIR = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner');
const COMPONENTS_DIR = join(ROOT, 'src', 'components');
const STYLES = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'styles.ts');

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (entry.endsWith('.tsx') || entry.endsWith('.ts')) out.push(full);
  }
  return out;
}

const MONO_PATTERN = /fontFamily\s*:\s*['"]monospace['"]/;

test('A7 · 0 inline `fontFamily: "monospace"` literals in src/app/(dash)/ads-scanner/**', () => {
  const hits = [];
  for (const f of walk(ADS_SCANNER_DIR)) {
    const src = readFileSync(f, 'utf8');
    if (MONO_PATTERN.test(src)) {
      // Report which lines matched for a legible failure.
      src.split('\n').forEach((line, i) => {
        if (MONO_PATTERN.test(line)) hits.push(`${f.replace(ROOT, '')}:${i + 1}`);
      });
    }
  }
  assert.equal(hits.length, 0, `ads-scanner monospace literal(s) found:\n  ${hits.join('\n  ')}`);
});

test('A7 · 0 inline `fontFamily: "monospace"` literals in src/components/**', () => {
  const hits = [];
  for (const f of walk(COMPONENTS_DIR)) {
    const src = readFileSync(f, 'utf8');
    if (MONO_PATTERN.test(src)) {
      src.split('\n').forEach((line, i) => {
        if (MONO_PATTERN.test(line)) hits.push(`${f.replace(ROOT, '')}:${i + 1}`);
      });
    }
  }
  assert.equal(hits.length, 0, `components monospace literal(s) found:\n  ${hits.join('\n  ')}`);
});

test('A7 · tableStyle baseline is 12px (was 13px per parent block · spec extension parity)', () => {
  const src = readFileSync(STYLES, 'utf8');
  assert.match(
    src,
    /export\s+const\s+tableStyle\s*:[^=]+=\s*\{[^}]*fontSize:\s*12\b/,
    'tableStyle must declare fontSize: 12 for row baseline',
  );
  assert.doesNotMatch(
    src,
    /export\s+const\s+tableStyle\s*:[^=]+=\s*\{[^}]*fontSize:\s*13\b/,
    'tableStyle must NOT retain the old 13px baseline',
  );
});

test('A7 · font-mono utility class is present at the sites that lost their inline monospace', () => {
  // Positive assertion mirroring the negative grep above — if a future refactor
  // strips the className without restoring inline fontFamily, mono cells go
  // sans-serif silently. Anchor on a few known landmarks:
  const anchors = [
    ['(dash)/ads-scanner/_components/AdsFlatView.tsx', /className="font-mono text-sm">\{a\.domain/],
    ['(dash)/ads-scanner/_components/AdvertisersAccordionView.tsx', /className="font-mono text-xs">\{adv\.advertiserId/],
    ['(dash)/ads-scanner/_components/primitives.tsx', /className="font-mono text-xs">\{id\}/],
    ['(dash)/ads-scanner/_components/DomainsAggView.tsx', /className="font-mono">\{d\.domain/],
    ['(dash)/ads-scanner/_components/SessionsView.tsx', /className="font-mono text-xs">\{s\.id/],
  ];
  for (const [relPath, pattern] of anchors) {
    const full = join(ROOT, 'src', 'app', relPath);
    const src = readFileSync(full, 'utf8');
    assert.match(src, pattern, `${relPath} must retain font-mono anchor`);
  }
});

test('A7 · FormatBadge fontSize bumped 10→11 (per spec: remove per-cell overrides below baseline)', () => {
  const src = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'primitives.tsx'), 'utf8');
  // Locate the FormatBadge function body.
  const bodyMatch = src.match(/export function FormatBadge[\s\S]+?^\}/m);
  assert.ok(bodyMatch, 'FormatBadge function must exist');
  const body = bodyMatch[0];
  assert.match(body, /fontSize:\s*11\b/, 'FormatBadge must use fontSize 11');
  assert.doesNotMatch(body, /fontSize:\s*10\b/, 'FormatBadge must NOT retain 10px override');
});
