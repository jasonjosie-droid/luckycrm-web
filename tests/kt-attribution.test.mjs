// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2 · D425 · D148 THỪA KẾ
// Source-truth coverage for src/lib/offers/attribution.ts.
// The four exports (offerIdOfAccount · linkIdsOfOffer · participationOfLink
// · offerIdOfParticipation) have ZERO M1 consumers (Master 2 Ask 3 acceptance
// · K-AFFPROFILE-CONSUMER-SWEEP-M2 debt block tracks the cockpit / list.ts /
// 34-file consumer sweep deferral).
//
// Runtime import is NOT possible from Node test — attribution.ts declares
// `import 'server-only'`, which throws when imported outside Next.js SSR. We
// verify all four contracts via source-truth grep + shape assertions on the
// file bytes. The legacy fallback branch (`account.affiliateOfferId ?? null`)
// is verified line-present so that during the M1↔M2 window, callers repointed
// to attribution.ts still work when refLinkId is null. A live-DB behaviour
// test lands with M2 (K-AFFPROFILE-CONSUMER-SWEEP-M2) once the first real
// consumer switches.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const eq = (a, b, m) => a === b ? ok(m) : bad(`${m} — got ${JSON.stringify(a)} expected ${JSON.stringify(b)}`);
const has = (s, needle, m) => (typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — missing ${needle}`);
const not = (s, needle, m) => !(typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — unexpected ${needle}`);
const READ = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');

console.log('K-AFFPROFILE-MODEL M1 · attribution.ts source-truth (D425)');

const src = READ('src/lib/offers/attribution.ts');

// ─── (a) Server-only boundary + prisma import ───────────────────────────
console.log('\n(a) D275 two-door · server-only import + prisma from @/lib/db');
has(src, "import 'server-only'", "top-level 'server-only' import present");
has(src, "from '@/lib/db'", 'prisma imported from @/lib/db');
// GUARD: attribution.ts must never fabricate workspaceId — it walks FK chains
// only, workspace scope is enforced upstream by visibleAccountsFilter etc.
not(src, 'workspaceId:', 'no workspaceId literal in attribution shape (ARCH §2.3)');

// ─── (b) Four exports · deferral marker (Master 2 Ask 3) ────────────────
console.log('\n(b) 4 exports · deferral marker per Ask 3 acceptance');
has(src, /export\s+async\s+function\s+offerIdOfAccount\s*\(/, 'offerIdOfAccount export line');
has(src, /export\s+async\s+function\s+linkIdsOfOffer\s*\(/, 'linkIdsOfOffer export line');
has(src, /export\s+async\s+function\s+participationOfLink\s*\(/, 'participationOfLink export line');
has(src, /export\s+async\s+function\s+offerIdOfParticipation\s*\(/, 'offerIdOfParticipation export line');
// Each export carries the deferral marker directly above.
{
  const chunks = src.split(/export\s+async\s+function\s+/);
  // First chunk is the file header + imports; subsequent chunks each begin with a fn body.
  const fnChunks = chunks.slice(1);
  eq(fnChunks.length, 4, '4 exported async functions in attribution.ts');
  const markers = (src.match(/consumer:\s*M2/g) || []).length;
  if (markers >= 4) ok(`consumer: M2 marker present ≥4 times (${markers})`);
  else bad(`expected ≥4 'consumer: M2' markers, got ${markers}`);
}

// ─── (c) offerIdOfAccount fallback branch (D425 M1↔M2 shim) ─────────────
console.log('\n(c) offerIdOfAccount · legacy affiliateOfferId fallback line-present');
has(src, /if\s*\(\s*account\.refLinkId\s*!=\s*null\s*\)/, 'refLink precedence branch present');
has(src, 'account.affiliateOfferId ?? null', 'legacy affiliateOfferId fallback line');
has(src, /if\s*\(\s*!\s*account\s*\)\s*return\s+null/, 'null-account guard returns null');

// ─── (d) linkIdsOfOffer · participation walk ────────────────────────────
console.log('\n(d) linkIdsOfOffer · walks offer → participations → refLinks');
has(src, /prisma\.refLink\.findMany/, 'linkIdsOfOffer uses prisma.refLink.findMany');
has(src, /where:\s*{\s*participation:\s*{\s*offerId\s*}\s*}/, 'linkIdsOfOffer where-clause participation.offerId');

// ─── (e) participationOfLink · returns nested profile + offer + code ────
console.log('\n(e) participationOfLink · nested select includes code + profileCode + projectCode');
has(src, /prisma\.refLink\.findUnique/, 'participationOfLink uses findUnique');
has(src, 'projectCode: true', 'select projectCode');
has(src, 'profileCode: true', 'select profileCode');
has(src, 'code: true', 'select participation code');

// ─── (f) offerIdOfParticipation · single lookup ─────────────────────────
console.log('\n(f) offerIdOfParticipation · single prisma call, returns offerId or null');
has(src, /prisma\.offerProfileParticipation\.findUnique/, 'offerIdOfParticipation findUnique');
has(src, 'row?.offerId ?? null', 'returns row?.offerId ?? null');

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
