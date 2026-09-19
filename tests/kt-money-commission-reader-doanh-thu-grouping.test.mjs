// K-MONEY-GRAIN kỳ 4 · M2 · γ · reader grain shift for commission tables.
// Both consumer sites — cockpit TIMELINE (`loadCommissionByPeriod`) and
// /affiliate-offers/[id]?tab=commission Doanh Thu (CommissionTab.tsx) — shift
// the grouping key from (offerId × earnedMonth × currency) to
// (refLinkId × earnedMonth × ...) per D424 SUPERSEDES D137. Legacy rows
// (refLinkId null · Cách A pre-golive) fall back to (offerId × ...) so both
// shapes co-exist in the UNION.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const has = (s, needle, m) => (typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — missing ${needle}`);
const READ = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');

console.log('K-MONEY-GRAIN kỳ 4 M2 · reader grain shift + Doanh Thu Link Ref col');

console.log('\n(a) src/lib/cockpit/tab-view-loaders.ts · loadCommissionByPeriod');
{
  const src = READ('src/lib/cockpit/tab-view-loaders.ts');
  has(src, 'D424', 'block cites D424 (grain shift)');
  has(src, 'SUPERSEDES D137', 'block flags D137 supersession');
  has(src, 'linkCode: string | null', 'CommByPeriod type widened with linkCode');
  has(src, 'viaCode: string | null', 'CommByPeriod widened with viaCode');
  has(src, 'participationCode: string | null', 'CommByPeriod widened with participationCode');
  has(src, 'refLinkId: number | null', 'CommByPeriod widened with refLinkId');
  has(src, 'affiliateOfferId: true', 'select widened to include affiliateOfferId (legacy grain fallback key)');
  has(src, 'refLinkId: true', 'select includes refLinkId');
  has(src, 'currentViaCode: true', 'select includes RefLink.currentViaCode (D421)');
  has(src, 'participation: { select: { code: true } }', 'select walks refLink → participation.code');
  has(src, /grainKey\s*=\s*r\.refLinkId\s*!=\s*null\s*\?\s*`L\$\{r\.refLinkId\}`\s*:\s*`O\$\{r\.affiliateOfferId\}`/, 'grain key: L<refLinkId> when new-shape, O<offerId> fallback');
}

console.log('\n(b) src/app/(dash)/affiliate-offers/[id]/_components/CommissionTab.tsx · Doanh Thu');
{
  const src = READ('src/app/(dash)/affiliate-offers/[id]/_components/CommissionTab.tsx');
  has(src, 'D424', 'block cites D424');
  has(src, 'SUPERSEDES D137', 'block flags D137 supersession');
  has(src, 'refLinkId: true', 'select already carries refLinkId (kỳ 2 δ baseline)');
  has(src, 'currentViaCode: true', 'select carries currentViaCode for Link Ref col label');
  has(src, /grainKey\s*=\s*e\.refLinkId\s*!=\s*null\s*\?\s*`L\$\{e\.refLinkId\}`\s*:\s*`O\$\{e\.affiliateOfferId\}`/, 'Doanh Thu grain key: L<refLinkId> new-shape, O<offerId> fallback');
  has(src, 'linkRefCode: e.refLink?.code ?? null', 'row initializer surfaces link code');
  has(src, 'linkViaCode: e.refLink?.currentViaCode ?? null', 'row initializer surfaces currentViaCode');
  has(src, 'Link Ref', 'Doanh Thu table renders Link Ref column header');
}

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
