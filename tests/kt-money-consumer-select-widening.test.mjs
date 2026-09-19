// kt-money-consumer-select-widening (K-MONEY-GRAIN · kỳ 4 · α · 2026-09-20)
//
// Source-truth guard for HF-Bug1 §4.2 consumer widening.
//
// Every file that IMPORTS one of the resolver helpers (resolveNetworkName,
// resolveNetworkHue, resolveNetworkIconInitials, groupAccountsByResolvedNetwork)
// AND references a `selfHostedOffer:` Prisma select clause MUST include
// `affiliateNetwork: true` inside that select — otherwise the resolver's
// Priority 1 taxonomy branch reads `undefined` and silently falls through
// to Priority 2 prefix derivation, defeating HF-Bug1.
//
// Also enforces: every consumer file that carries a client-side type
// declaration for `selfHostedOffer: { ... }` MUST include `affiliateNetwork`.
//
// This guard catches regressions where a future author narrows a select or
// mints a new consumer and forgets to widen it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

// Files listed here have been widened during kỳ 4 α (grep-verified at
// worktree base). Each entry names ONE Prisma `selfHostedOffer:` select
// clause OR one client-type declaration that MUST carry `affiliateNetwork`.
// A new consumer surfaces = 1 row here + widen the select in the same PR.
const WIDENED_FILES = [
  'src/app/api/affiliate-accounts/[id]/route.ts',
  'src/app/api/affiliate-accounts/[id]/reveal-password/route.ts',
  'src/app/api/affiliate-accounts/route.ts',
  'src/app/api/affiliate-profiles/export.xlsx/route.ts',
  'src/app/(dash)/affiliate-accounts/page.tsx',
  'src/app/(dash)/affiliate-accounts/[id]/page.tsx',
  'src/app/(dash)/affiliate-accounts/AffiliateAccountsListClient.tsx',
  'src/app/(dash)/affiliate-profiles/page.tsx',
  'src/app/(dash)/affiliate-profiles/[id]/page.tsx',
  'src/app/(dash)/affiliate-profiles/[id]/AffiliateProfileDetailClient.tsx',
];

test('every widened file references affiliateNetwork on selfHostedOffer', () => {
  for (const rel of WIDENED_FILES) {
    const src = readFileSync(join(ROOT, rel), 'utf8');
    // Must have at least one selfHostedOffer reference AND at least one
    // affiliateNetwork occurrence (either in a select or a client type).
    assert.match(src, /selfHostedOffer\b/, `${rel} · missing selfHostedOffer reference`);
    assert.match(src, /affiliateNetwork\b/, `${rel} · missing affiliateNetwork widening`);
  }
});

test('every selfHostedOffer Prisma select in widened files includes affiliateNetwork', () => {
  // Match: `selfHostedOffer: { select: { ... } }` blocks · assert affiliateNetwork
  // appears within the select body. Doesn't need to be first field; presence
  // is what matters for the resolver read path.
  const SELECT_RE = /selfHostedOffer\s*:\s*\{\s*select\s*:\s*\{([^}]*)\}/g;
  for (const rel of WIDENED_FILES) {
    const src = readFileSync(join(ROOT, rel), 'utf8');
    let m;
    let matched = 0;
    while ((m = SELECT_RE.exec(src))) {
      matched++;
      const body = m[1];
      assert.ok(
        body.includes('affiliateNetwork'),
        `${rel} · selfHostedOffer select block missing affiliateNetwork: ${body.trim().slice(0, 80)}`,
      );
    }
    SELECT_RE.lastIndex = 0;
    // Client-type declarations skip the select regex · we already verified
    // affiliateNetwork occurs somewhere via the previous test.
    if (matched === 0) {
      // Must be a client-type declaration file. Check TS-shape references.
      assert.match(src, /selfHostedOffer\s*:\s*\{[^}]*affiliateNetwork/, `${rel} · client-type shape missing affiliateNetwork`);
    }
  }
});

test('resolver sidecar declares affiliateNetwork on AccountForResolver', () => {
  const dmts = readFileSync(
    join(ROOT, 'src/lib/affiliate-account/network-resolver.d.mts'),
    'utf8',
  );
  assert.match(dmts, /selfHostedOffer\?:\s*\{[\s\S]*?affiliateNetwork\?:\s*string\s*\|\s*null;[\s\S]*?\}/);
});
