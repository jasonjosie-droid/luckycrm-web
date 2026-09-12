// K-TRAFFIC-V2-INTAKE-β · Affiliate Offers per-row Traffic Analysis link source-truth guard.
// Verifies src/app/(dash)/affiliate-offers/page.tsx adds a per-row deep-link inside the
// Offer cell landingDomain block WITHOUT converting the page to a Client Component.
//
// D264 · strip comment lines before source-matching literal strings.
//
// Guard chain — 6 assertion (≥5 per amendment):
//   M1  · Per-row <Link href={/traffic-analysis?domains=encoded landingDomain}> rendered
//         INSIDE the existing {r.landingDomain ? …} branch (guard preserved: null/empty rows skip)
//   M2  · URL uses encodeURIComponent(r.landingDomain) (special-char safety)
//   M3  · Anchor text includes '→ Traffic Analysis' (Vietnamese context, ASCII arrow, exact copy)
//   M4  · page.tsx remains a Server Component: NO 'use client' directive
//   M5  · OffersTable function still inline in page.tsx (K-AFFOFF-V2 landed shape preserved
//         · amendment §OVERRIDE-C item #5 verify path resolution)
//   M6  · No stray useState / client-hook imports introduced (RSC purity anchor)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const PAGE = join(ROOT, 'src/app/(dash)/affiliate-offers/page.tsx');

let pass = 0;
let fail = 0;
function ok(m) { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

function stripComments(src) {
  return src
    .split('\n')
    .filter((ln) => !/^\s*(\/\/|\/\*|\*|\*\/)/.test(ln))
    .join('\n');
}

console.log('\n▶ kt/K-TRAFFIC-V2-INTAKE-β · OFFERS-PERROW · 6 assertion');

const rawSrc = readFileSync(PAGE, 'utf8');
const src = stripComments(rawSrc);

// M1 · Per-row Link INSIDE {r.landingDomain ? …} block (guard preserved).
{
  const block = src.match(/\{r\.landingDomain\s*\?\s*\([\s\S]*?\)\s*:\s*null\}/)?.[0] ?? '';
  assert(
    /<Link[\s\S]*?href=\{`\/traffic-analysis\?domains=/.test(block),
    'M1 · <Link href="/traffic-analysis?domains=…"> rendered inside {r.landingDomain ? …} block',
  );
}

// M2 · URL uses encodeURIComponent(r.landingDomain).
{
  const block = src.match(/\{r\.landingDomain\s*\?\s*\([\s\S]*?\)\s*:\s*null\}/)?.[0] ?? '';
  assert(
    /encodeURIComponent\(r\.landingDomain\)/.test(block),
    'M2 · href builds via encodeURIComponent(r.landingDomain)',
  );
}

// M3 · Anchor text = '→ Traffic Analysis' (exact copy).
{
  const block = src.match(/\{r\.landingDomain\s*\?\s*\([\s\S]*?\)\s*:\s*null\}/)?.[0] ?? '';
  assert(
    /→ Traffic Analysis/.test(block),
    'M3 · Anchor text contains "→ Traffic Analysis"',
  );
}

// M4 · page.tsx remains RSC (no 'use client' directive).
assert(
  !/^\s*['"]use client['"]/m.test(rawSrc),
  'M4 · page.tsx remains a Server Component — no "use client" directive',
);

// M5 · OffersTable function still declared inline in page.tsx.
assert(
  /function OffersTable\(/.test(src),
  'M5 · OffersTable function still inline in page.tsx (K-AFFOFF-V2 landed shape preserved)',
);

// M6 · No client-only hooks introduced (grep useState/useRouter/useEffect in stripped src).
assert(
  !/from\s+['"]react['"];[\s\S]*useState/.test(src) &&
    !/import\s+.*useState.*from\s+['"]react['"]/.test(src) &&
    !/from\s+['"]next\/navigation['"]/.test(src),
  'M6 · No useState / useRouter / next/navigation imports introduced (RSC purity)',
);

console.log(`\n[K-TRAFFIC-V2-INTAKE-β · OFFERS-PERROW] ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
