// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2 · D421 · D422
// Source-truth for reflink lifecycle:
//   • PATCH /api/links/[id] on viaCode change: closes current RefLinkViaHistory
//     row (validTo=now) and opens new row (validFrom=now, validTo=null).
//     RefLink.id + code UNCHANGED. viaCodeAtRecord on historical money rows is
//     preserved (guard: PATCH never touches CommissionEntry/CampaignTopup/Expense).
//   • DELETE soft (active=false) when referenced by CID/commission/topup/expense;
//     hard delete only when clean.
//   • POST /api/participations/[id]/links: seq = max+1 (NEVER re-uses).

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const has = (s, needle, m) => (typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — missing ${needle}`);
const not = (s, needle, m) => !(typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — unexpected ${needle}`);

const READ = (p) => readFileSync(resolve(process.cwd(), p), 'utf8');

console.log('K-AFFPROFILE-MODEL M1 · reflink lifecycle guards');

console.log('\n(a) PATCH /api/links/[id] · viaCode change closes+opens history (D421)');
{
  const src = READ('src/app/api/links/[id]/route.ts');
  has(src, 'refLinkViaHistory.updateMany', 'closes current row (updateMany where validTo:null)');
  has(src, 'validTo: new Date()', 'sets validTo=now on close');
  has(src, 'refLinkViaHistory.create', 'opens new row on new viaCode');
  has(src, 'REFLINK.VIA_CHANGE', 'audit action VIA_CHANGE');
  // RefLink identity preserved — no update touching code or participationId
  not(src, /update[^)]*code:/, 'PATCH never edits RefLink.code (identity stable)');
  not(src, /update[^)]*participationId:/, 'PATCH never edits participationId');
  // PATCH never touches historical money rows
  not(src, 'commissionEntry.update', 'PATCH does not rewrite commission rows');
  not(src, 'campaignTopup.update', 'PATCH does not rewrite topup rows');
  not(src, 'expense.update', 'PATCH does not rewrite expense rows');
}

console.log('\n(b) DELETE /api/links/[id] · soft when referenced, hard when clean');
{
  const src = READ('src/app/api/links/[id]/route.ts');
  has(src, "checkApiRole('LEADER')", 'DELETE gated LEADER+');
  has(src, 'googleAdsAccount.count', 'counts CID references');
  has(src, 'commissionEntry.count', 'counts commission references');
  has(src, 'campaignTopup.count', 'counts topup references');
  has(src, 'expense.count', 'counts expense references');
  has(src, 'active: false', 'soft delete sets active=false');
  has(src, 'REFLINK.SOFT_DELETE', 'soft delete audit action');
  has(src, 'refLinkViaHistory.deleteMany', 'hard delete cleans history rows');
  has(src, 'refLink.delete', 'hard delete removes RefLink');
}

console.log('\n(c) POST /api/participations/[id]/links · seq never re-used (D422)');
{
  const src = READ('src/app/api/participations/[id]/links/route.ts');
  has(src, "orderBy: { seq: 'desc' }", 'query max seq');
  has(src, '(highest?.seq ?? 0) + 1', 'seq = max + 1');
  has(src, 'composeRefLinkCode', 'derives code via composeRefLinkCode');
  has(src, 'REFLINK.CREATE', 'audit action CREATE');
}

console.log('\n(d) participation DELETE · soft when links have data, hard when clean');
{
  const src = READ('src/app/api/participations/[id]/route.ts');
  has(src, 'PARTICIPATION.SOFT_DELETE', 'soft delete audit');
  has(src, 'PARTICIPATION.DELETE', 'hard delete audit');
  has(src, "checkApiRole('LEADER')", 'DELETE gated LEADER+');
}

console.log('\n(e) participation POST · self-hosted auto-creates 1-1 account row (D426)');
{
  const src = READ('src/app/api/offers/[id]/participations/route.ts');
  has(src, 'selfHosted', 'reads selfHosted flag from body');
  has(src, 'selfHostedOfferId: offer.id', 'sets selfHostedOfferId=offer.id for self-hosted');
  has(src, "'self-hosted'", "sentinel 'self-hosted' fallback when offer.affiliateNetwork empty");
  has(src, 'network-account-not-of-profile', 'marketplace path verifies account belongs to profile');
  has(src, 'PARTICIPATION.CREATE', 'audit action CREATE');
}

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
