// K-MONEY-GRAIN kỳ 4 · M4 · γ · Profile Code + owner-name chip for AdsTab
// and the cockpit ref table (D436 owner-prefix semantic · D437 short prefix).
// Server-side: CockpitRefRow widened with profileCode + ownerName resolved
// via GoogleAdsAccount → refLink → participation → profile → owner chain.
// Client-side: two consumer sites render `${profileCode} · ${ownerName}` as
// `.aod-owner-chip` when both fields are present, absent when either is null.

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const has = (s, needle, m) => (typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — missing ${needle}`);
const READ = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');

console.log('K-MONEY-GRAIN kỳ 4 M4 · Profile Code owner-join chip');

console.log('\n(a) src/lib/cockpit/types.ts · CockpitRefRow shape');
{
  const src = READ('src/lib/cockpit/types.ts');
  has(src, 'K-MONEY-GRAIN kỳ 4 M4', 'CockpitRefRow carries M4 D-record note');
  has(src, 'D436', 'cites D436 (owner-prefix semantic)');
  has(src, 'profileCode: string | null', 'profileCode added (nullable)');
  has(src, 'ownerName: string | null', 'ownerName added (nullable)');
}

console.log('\n(b) src/lib/cockpit/fetch-data.ts · widened ACCOUNT_SELECT + refRow builder');
{
  const src = READ('src/lib/cockpit/fetch-data.ts');
  has(src, 'D436', 'cites D436');
  // ACCOUNT_SELECT includes the join hop.
  has(src, /refLink:\s*\{[\s\S]*participation:\s*\{[\s\S]*profile:\s*\{[\s\S]*profileCode:\s*true[\s\S]*owner:\s*\{\s*select:\s*\{\s*name:\s*true/m, 'ACCOUNT_SELECT walks refLink → participation → profile → owner.name');
  // Type block also carries the shape.
  has(src, /refLink:\s*\{\s*\n?\s*participation:\s*\{\s*\n?\s*profile:\s*\{\s*\n?\s*profileCode:\s*string\s*\|\s*null/m, 'AccountRow type mirrors the nested optional shape');
  // Row builder resolves label from first account with a profile.
  has(src, 'firstProfile', 'refRows builder resolves firstProfile helper');
  has(src, 'profileCode: firstProfile?.profileCode ?? null', 'row profileCode nullable resolution');
  has(src, "ownerName: firstProfile?.owner?.name ?? null", 'row ownerName nullable resolution');
}

console.log('\n(c) src/app/(dash)/affiliate-offers/[id]/_components/AdsTab.tsx · chip render');
{
  const src = READ('src/app/(dash)/affiliate-offers/[id]/_components/AdsTab.tsx');
  has(src, 'D436', 'AdsTab widen block cites D436');
  has(src, 'profileCode: r.profileCode', 'refMoneyByRefId carries profileCode from CockpitRefRow');
  has(src, 'ownerName: r.ownerName', 'refMoneyByRefId carries ownerName from CockpitRefRow');
  has(src, 'aod-owner-chip', 'AdsTab renders .aod-owner-chip class');
  has(src, 'aod-owner-code', 'chip has .aod-owner-code inner span');
  has(src, 'aod-owner-name', 'chip has .aod-owner-name inner span');
  has(src, "data-net=\"violet\"", 'chip carries data-net="violet" hue attribute (D440 hue-family alias)');
  has(src, 'profileCode && ownerName', 'chip render guarded on both fields present (null-safe)');
}

console.log('\n(d) src/components/cockpit/OfferCockpitView.tsx · chip parity');
{
  const src = READ('src/components/cockpit/OfferCockpitView.tsx');
  has(src, 'D436', 'OfferCockpitView cites D436');
  has(src, 'aod-owner-chip', 'renders .aod-owner-chip class');
  has(src, 'r.profileCode && r.ownerName', 'chip render guarded on both fields');
}

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
