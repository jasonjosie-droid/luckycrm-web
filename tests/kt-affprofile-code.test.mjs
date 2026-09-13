// K-AFFPROFILE-MODEL M1 · 2026-09-13 · Master 2
// Behaviour + source-truth for the 3 sidecars (D309):
//   code.mjs · offer-code.mjs · network-kind.mjs
// (a) Profile code generator: initials → widened form → per-owner sequence
// (b) Offer code generator: rootLabelOf + resolveOfferCode + widening
// (c) Participation / RefLink code composition
// (d) Network-kind classification: 27 keys mapped + unknown → SELF_HOSTED
// (e) Source-truth ÂM: sidecars are pure (no server-only, no prisma import)

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildPrefixCandidates,
  prefixForOwner,
  extractPrefix,
  extractSeq,
  generateProfileCode,
} from '../src/lib/affiliate-profile/code.mjs';
import {
  rootLabelOf,
  buildOfferPrefixCandidates,
  resolveOfferCode,
  composeParticipationCode,
  composeRefLinkCode,
} from '../src/lib/affiliate-profile/offer-code.mjs';
import {
  MARKETPLACE,
  SELF_HOSTED,
  NETWORK_KIND,
  classifyNetwork,
  isMarketplace,
  isSelfHosted,
  knownNetworkKeys,
} from '../src/lib/affiliate-profile/network-kind.mjs';

let pass = 0, fail = 0;
const ok = (m) => { console.log(`  ✓ ${m}`); pass++; };
const bad = (m) => { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; };
const eq = (a, b, m) => a === b ? ok(m) : bad(`${m} — got ${JSON.stringify(a)} expected ${JSON.stringify(b)}`);
const has = (s, needle, m) => s.includes(needle) ? ok(m) : bad(`${m} — missing "${needle}"`);
const not = (s, needle, m) => !s.includes(needle) ? ok(m) : bad(`${m} — unexpected "${needle}"`);

const CWD = process.cwd();
const R = (p) => resolve(CWD, p);
const READ = (p) => readFileSync(R(p), 'utf8');

console.log('K-AFFPROFILE-MODEL M2 · code sidecar guards (D436/D437 · Jason phán post-M1)');

// ─── (a) Profile code · D436 name-form default ──────────────────────────────
console.log('\n(a) code.mjs · profile code default = name-form (D436) · widen with numeric suffix');
{
  // D436: default = <initials-of-all-but-last><FULL_LAST_WORD> uppercased no diacritics.
  eq(buildPrefixCandidates('Nguyễn Văn Minh')[0], 'NVMINH', 'name-form(Nguyễn Văn Minh) = NVMINH');
  eq(buildPrefixCandidates('Nguyễn Văn Minh')[1], 'NVMINH2', 'collision widens with suffix 2');
  eq(buildPrefixCandidates('John Smith')[0], 'JSMITH', 'name-form(John Smith) = JSMITH');
  eq(buildPrefixCandidates('Mary Jane Watson')[0], 'MJWATSON', 'name-form(Mary Jane Watson) = MJWATSON');
  eq(buildPrefixCandidates('Đăng')[0], 'DANG', 'single-word Đăng → DANG (diacritics stripped)');
  // Two owners with identical name-form → widening triggers.
  const existing = [
    { profileCode: 'NVMINH-01', ownerUserId: 5, fullName: 'Nguyễn Văn Minh' },
    { profileCode: 'NVMINH-02', ownerUserId: 5, fullName: 'Nguyễn Văn Minh' },
  ];
  eq(prefixForOwner({ fullName: 'Nguyễn Văn Minh', ownerUserId: 5, existing }), 'NVMINH',
    'owner 5 reuses their existing prefix NVMINH');
  // Different owner with identical name-form → widens to NVMINH2 (numeric suffix).
  const wide = prefixForOwner({ fullName: 'Nguyễn Vĩ Minh', ownerUserId: 7, existing });
  eq(wide, 'NVMINH2', 'owner 7 with same name-form widens to NVMINH2 (D436 · numeric suffix)');

  eq(generateProfileCode({ fullName: 'Nguyễn Văn Minh', ownerUserId: 5, existing }), 'NVMINH-03',
    'next seq for owner 5 = NVMINH-03');
  eq(extractPrefix('EVER-NVMINH-01-L01'), 'EVER-NVMINH-01', 'extractPrefix strips last -nn');
  eq(extractSeq('NVMINH-07'), 7, 'extractSeq returns 7');
  eq(extractSeq('bogus'), 0, 'extractSeq returns 0 on malform');
}

// ─── (b/c) Offer code · D437 first-4-letters default ──────────────────────
console.log('\n(b/c) offer-code.mjs · first-4-letters default (D437) · widen 5/6/7/8 on collision');
{
  eq(rootLabelOf('https://everbee.io/pricing'), 'everbee', 'rootLabelOf strips protocol+path+tld');
  eq(rootLabelOf('www.amazon.co.uk'), 'amazon', 'rootLabelOf handles www + multi-part tld');
  const c = buildOfferPrefixCandidates('everbee.io');
  eq(c[0], 'EVER', 'first-4-letters(everbee) = EVER (D437 · vowel/consonant logic dropped)');
  eq(c[1], 'EVERB', 'widen to 5 chars');
  eq(c[2], 'EVERBE', 'widen to 6 chars');
  eq(buildOfferPrefixCandidates('blotato.com')[0], 'BLOT', 'first-4-letters(blotato) = BLOT');
  eq(buildOfferPrefixCandidates('scispace.com')[0], 'SCIS', 'first-4-letters(scispace) = SCIS');
  // Registry reuse
  const reg = [{ rootDomain: 'everbee.io', code: 'EVER' }];
  const r1 = resolveOfferCode({ rootDomain: 'everbee.io', existing: reg });
  eq(r1.code, 'EVER', 'existing rootDomain reuses code');
  eq(r1.isNew, false, 'isNew=false for existing');
  const r2 = resolveOfferCode({ rootDomain: 'evercore.io', existing: reg });
  // 'evercore' first 4 = 'EVER' → collides → widens to 'EVERC'
  eq(r2.code, 'EVERC', 'evercore.io collides with EVER → widens to EVERC');
  eq(r2.isNew, true, 'isNew=true for new rootDomain');
  eq(composeParticipationCode('EVER', 'NVMINH-01'), 'EVER-NVMINH-01', 'compose participation code');
  eq(composeRefLinkCode('EVER-NVMINH-01', 1), 'EVER-NVMINH-01-L01', 'compose ref-link code seq 1');
  eq(composeRefLinkCode('EVER-NVMINH-01', 42), 'EVER-NVMINH-01-L42', 'compose ref-link code seq 42');
}

// ─── (d) Network kind ─────────────────────────────────────────────────────
console.log('\n(d) network-kind.mjs · 27 keys + fail-safe (D420/D426)');
{
  const known = knownNetworkKeys();
  if (known.length === 28) ok('27 network keys + 1 sentinel = 28 total');
  else bad(`expected 28 keys, got ${known.length}`);
  eq(classifyNetwork('Impact'), MARKETPLACE, 'Impact = MARKETPLACE');
  eq(classifyNetwork('Rewardful'), SELF_HOSTED, 'Rewardful = SELF_HOSTED');
  eq(classifyNetwork('self-hosted'), SELF_HOSTED, 'sentinel = SELF_HOSTED');
  eq(classifyNetwork('unknown-network-xyz'), SELF_HOSTED, 'unknown → SELF_HOSTED (fail-safe)');
  eq(isMarketplace('CJ Affiliate'), true, 'CJ Affiliate marketplace');
  eq(isSelfHosted('UpPromote'), true, 'UpPromote self-hosted');
  // Every key in the source SIGNATURES must appear in NETWORK_KIND (E35: no orphan).
  const sigSrc = READ('src/lib/parsers/affiliate-network.ts');
  const sigKeys = new Set();
  for (const m of sigSrc.matchAll(/network:\s*'([^']+)'/g)) sigKeys.add(m[1]);
  let missing = 0;
  for (const k of sigKeys) {
    if (!(k in NETWORK_KIND)) { bad(`SIGNATURES key "${k}" absent from NETWORK_KIND`); missing++; }
  }
  if (missing === 0) ok(`all ${sigKeys.size} SIGNATURES keys classified in NETWORK_KIND`);
}

// ─── (e) Purity guards ────────────────────────────────────────────────────
console.log('\n(e) sidecar purity (D275/D309 · no server-only, no prisma import)');
for (const p of ['src/lib/affiliate-profile/code.mjs', 'src/lib/affiliate-profile/offer-code.mjs', 'src/lib/affiliate-profile/network-kind.mjs']) {
  const src = READ(p);
  not(src, "'server-only'", `${p} has no 'server-only' import statement`);
  not(src, "from '@/lib/db'", `${p} has no prisma db import`);
  not(src, "from '@prisma/client'", `${p} has no prisma client import`);
}

console.log(`\n${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
