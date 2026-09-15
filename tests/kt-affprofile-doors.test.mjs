// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2
// Source-truth guard for the 11 new door route.ts files. Focus: ARCH §2.3
// (session identity only, no client workspaceId/role/ownerUserId), password home
// (D104: Encryptor.encrypt('aes-256-gcm', …) only in AffiliateNetworkAccount
// routes — never on offer PATCH after M1), FOUNDER+ gate on reveal-password.

import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const has = (s, needle, m) => (typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — missing ${needle}`);
const not = (s, needle, m) => !(typeof needle === 'string' ? s.includes(needle) : needle.test(s)) ? ok(m) : bad(`${m} — unexpected ${needle}`);

const CWD = process.cwd();
const R = (p) => resolve(CWD, p);
const READ = (p) => readFileSync(R(p), 'utf8');

console.log('K-AFFPROFILE-MODEL M1 · door guards');

const NEW_DOORS = [
  'src/app/api/affiliate-profiles/route.ts',
  'src/app/api/affiliate-profiles/[id]/route.ts',
  'src/app/api/affiliate-profiles/[id]/handover/route.ts',
  'src/app/api/affiliate-profiles/[id]/archive/route.ts',
  'src/app/api/affiliate-accounts/route.ts',
  'src/app/api/affiliate-accounts/[id]/route.ts',
  'src/app/api/affiliate-accounts/[id]/reveal-password/route.ts',
  'src/app/api/offers/[id]/participations/route.ts',
  'src/app/api/participations/[id]/route.ts',
  'src/app/api/participations/[id]/links/route.ts',
  'src/app/api/links/[id]/route.ts',
];

console.log('\n(a) all 11 new doors exist');
for (const p of NEW_DOORS) existsSync(R(p)) ? ok(p) : bad(`missing ${p}`);

console.log('\n(b) every write door calls checkApiRole (D211/ARCH §2.3)');
for (const p of NEW_DOORS) {
  const src = READ(p);
  const writeMethod = /export async function (POST|PATCH|DELETE|PUT)/.test(src);
  if (writeMethod) has(src, 'checkApiRole', `${p}: has checkApiRole gate`);
}

console.log('\n(c) reveal-password is FOUNDER+ (D104/D51)');
{
  const src = READ('src/app/api/affiliate-accounts/[id]/reveal-password/route.ts');
  has(src, "checkApiRole('FOUNDER')", 'reveal-password: FOUNDER+ gate');
  has(src, "Encryptor.decrypt('aes-256-gcm'", 'reveal-password: aes-256-gcm decrypt');
  // D442 (Jason phán 15/09 · Q-AUD-03 LỐI A): kỳ 3 γ realigned the audit
  // action string to match classifier prefix `ACCOUNT.PASSWORD_*` (dual-accept
  // preserved backward-compat in offer-history.mjs). This M1 door test now
  // asserts the new canonical string.
  has(src, "ACCOUNT.PASSWORD_REVEAL", 'reveal-password: audit action');
}

console.log('\n(d) client-supplied workspaceId/role/ownerUserId are NEVER accepted (ARCH §2.3 · D411 GUARD)');
for (const p of NEW_DOORS) {
  const src = READ(p);
  not(src, /body\.workspaceId|body\.role|body\.ownerUserId/, `${p}: no body.workspaceId/role/ownerUserId`);
  // Also reject the destructure form.
  not(src, /const\s*{[^}]*workspaceId[^}]*}\s*=\s*body/, `${p}: no destructure of body.workspaceId`);
}

console.log('\n(e) password home: only affiliate-accounts routes encrypt aes-256-gcm; offers PATCH does NOT');
{
  const acctRoute = READ('src/app/api/affiliate-accounts/route.ts');
  const acctIdRoute = READ('src/app/api/affiliate-accounts/[id]/route.ts');
  has(acctRoute, "Encryptor.encrypt('aes-256-gcm'", 'affiliate-accounts POST encrypts');
  has(acctIdRoute, "Encryptor.encrypt('aes-256-gcm'", 'affiliate-accounts PATCH encrypts');
  const offerPatch = READ('src/app/api/offers/[id]/route.ts');
  not(offerPatch, "Encryptor.encrypt('aes-256-gcm'", 'offers PATCH: NO Encryptor.encrypt after M1');
  not(offerPatch, 'data.regPasswordEnc', 'offers PATCH: NO data.regPasswordEnc assignment after M1');
  has(offerPatch, "'regPassword-moved'", 'offers PATCH: regPassword returns 410 with regPassword-moved');
}

console.log('\n(f) offers POST no longer accepts client projectCode (D402/D418)');
{
  const src = READ('src/app/api/offers/route.ts');
  has(src, 'projectCode-machine-generated', 'offers POST rejects client projectCode');
  has(src, 'resolveOfferCode', 'offers POST calls resolveOfferCode (registry-driven)');
  has(src, 'offerDomainPrefix', 'offers POST touches OfferDomainPrefix registry');
}

console.log('\n(g) users deactivate wraps in $transaction with returnProfilesOfUser (R-M2)');
{
  const src = READ('src/app/api/users/[id]/route.ts');
  has(src, 'returnProfilesOfUser', 'users DELETE imports returnProfilesOfUser');
  has(src, 'prisma.$transaction', 'users DELETE uses $transaction');
}

console.log('\n(h) visibility helper: source-truth visibleProfilesFilter in access.ts (R-M1)');
{
  const src = READ('src/lib/access.ts');
  has(src, 'visibleProfilesFilter', 'access.ts exports visibleProfilesFilter');
  has(src, 'FOUNDER', 'ladder covers FOUNDER');
  has(src, 'LEADER', 'ladder covers LEADER');
  has(src, 'ownerUserId', 'STAFF branch keyed by ownerUserId = session.sub');
}

console.log('\n(i) handover.ts: downward-only guard + audit (D410)');
{
  const src = READ('src/lib/affiliate-profile/handover.ts');
  has(src, "'server-only'", 'handover imports server-only (D275)');
  has(src, 'handover-not-downward', 'downward-only rejection code');
  has(src, 'AFFILIATE_PROFILE.HANDOVER', 'audit action HANDOVER');
  has(src, 'AFFILIATE_PROFILE.RETURN', 'audit action RETURN (deactivate)');
  has(src, 'resolveReturnTarget', 'D417 fallback resolver present');
}

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
