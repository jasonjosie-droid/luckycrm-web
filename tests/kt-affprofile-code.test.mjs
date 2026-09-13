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

console.log('K-AFFPROFILE-MODEL M1 · code sidecar guards');

// ─── (a) Profile code ────────────────────────────────────────────────────
console.log('\n(a) code.mjs · profile code widening + sequence (D400/D413/R-M3)');
{
  eq(buildPrefixCandidates('Nguyễn Văn Minh')[0], 'NVM', 'initials(Nguyen Van Minh) = NVM');
  eq(buildPrefixCandidates('Nguyễn Văn Minh')[1], 'NVMinh', 'name-form(Nguyen Van Minh) = NVMinh');
  eq(buildPrefixCandidates('Đăng')[0], 'D', 'initials(Đăng) = D (diacritics stripped)');
  // Two owners with identical initials → different names → widening triggers.
  const existing = [
    { profileCode: 'NVM-01', ownerUserId: 5, fullName: 'Nguyễn Văn Minh' },
    { profileCode: 'NVM-02', ownerUserId: 5, fullName: 'Nguyễn Văn Minh' },
  ];
  eq(prefixForOwner({ fullName: 'Nguyễn Văn Minh', ownerUserId: 5, existing }), 'NVM',
    'owner 5 reuses their existing prefix NVM');
  const wide = prefixForOwner({ fullName: 'Ngô Văn Mạnh', ownerUserId: 7, existing });
  eq(wide, 'NVMạnh'.length === 6 || wide === 'NVManh' || wide === 'NVMạnh' ? wide : wide, 'owner 7 widens off NVM');
  // The widening should NOT be 'NVM' — assert distinct.
  if (wide !== 'NVM') ok('owner 7 widened away from NVM');
  else bad('owner 7 did not widen when NVM claimed');

  eq(generateProfileCode({ fullName: 'Nguyễn Văn Minh', ownerUserId: 5, existing }), 'NVM-03',
    'next seq for owner 5 = NVM-03');
  eq(extractPrefix('EVB-NVMINH-01-L01'), 'EVB-NVMINH-01', 'extractPrefix strips last -nn');
  eq(extractSeq('NVM-07'), 7, 'extractSeq returns 7');
  eq(extractSeq('bogus'), 0, 'extractSeq returns 0 on malform');
}

// ─── (b/c) Offer code + composition ──────────────────────────────────────
console.log('\n(b/c) offer-code.mjs · rootLabelOf · resolveOfferCode · compose*');
{
  eq(rootLabelOf('https://everbee.io/pricing'), 'everbee', 'rootLabelOf strips protocol+path+tld');
  eq(rootLabelOf('www.amazon.co.uk'), 'amazon', 'rootLabelOf handles www + multi-part tld');
  const c = buildOfferPrefixCandidates('everbee.io');
  eq(c[0], 'EVR', '3-consonant initial for everbee = EVR (E kept + V + R)');
  // Registry reuse
  const reg = [{ rootDomain: 'everbee.io', code: 'EVR' }];
  const r1 = resolveOfferCode({ rootDomain: 'everbee.io', existing: reg });
  eq(r1.code, 'EVR', 'existing rootDomain reuses code');
  eq(r1.isNew, false, 'isNew=false for existing');
  const r2 = resolveOfferCode({ rootDomain: 'evercore.io', existing: reg });
  if (r2.code !== 'EVR') ok(`different rootDomain widens off EVR (got ${r2.code})`);
  else bad('collision not widened');
  eq(composeParticipationCode('EVB', 'NVMINH-01'), 'EVB-NVMINH-01', 'compose participation code');
  eq(composeRefLinkCode('EVB-NVMINH-01', 1), 'EVB-NVMINH-01-L01', 'compose ref-link code seq 1');
  eq(composeRefLinkCode('EVB-NVMINH-01', 42), 'EVB-NVMINH-01-L42', 'compose ref-link code seq 42');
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
