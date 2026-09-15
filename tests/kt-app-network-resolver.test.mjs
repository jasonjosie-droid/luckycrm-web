// kt-app-network-resolver (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)
//
// Verifies pure display resolver (D441 · Q-84 Finding A):
//   TIER A · resolveNetworkName
//     - marketplace: networkKey verbatim (Impact / CJ / ...)
//     - self-hosted: derived from selfHostedOffer.projectCode via registry
//     - handles unknown prefix (fallback: "<PREFIX> (self-hosted)")
//     - handles missing selfHostedOffer join (fallback: "self-hosted (unknown)")
//   TIER B · resolveNetworkHue + resolveNetworkIconInitials
//   TIER C · groupAccountsByResolvedNetwork
//     - collapses variant casing (Impact + impact + IMPACT → single group)
//     - self-hosted rows with same derived network merge into that network group
//     - preserves first-occurrence order

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveNetworkName,
  resolveNetworkHue,
  resolveNetworkIconInitials,
  groupAccountsByResolvedNetwork,
} from '../src/lib/affiliate-account/network-resolver.mjs';

// ══════════════════════════════ TIER A · resolveNetworkName ══════════════════════════════

test('resolveNetworkName · marketplace with known networkKey', () => {
  const r = resolveNetworkName({ networkKey: 'impact', selfHostedOfferId: null });
  assert.equal(r, 'Impact');
});

test('resolveNetworkName · marketplace preserves case-normalized display', () => {
  const r = resolveNetworkName({ networkKey: 'shareasale', selfHostedOfferId: null });
  assert.equal(r, 'ShareASale');
});

test('resolveNetworkName · marketplace with unknown networkKey returns raw', () => {
  const r = resolveNetworkName({ networkKey: 'my-custom-network', selfHostedOfferId: null });
  assert.equal(r, 'my-custom-network');
});

test('resolveNetworkName · self-hosted derives from projectCode EVER → Everbee', () => {
  const r = resolveNetworkName({
    networkKey: 'self-hosted',
    selfHostedOfferId: 42,
    selfHostedOffer: { projectCode: 'EVER-blotato.com' },
  });
  assert.equal(r, 'Everbee');
});

test('resolveNetworkName · self-hosted with unknown prefix falls back', () => {
  const r = resolveNetworkName({
    networkKey: 'self-hosted',
    selfHostedOfferId: 99,
    selfHostedOffer: { projectCode: 'ZZZZ-mystery.com' },
  });
  assert.equal(r, 'ZZZZ (self-hosted)');
});

test('resolveNetworkName · self-hosted without projectCode falls back', () => {
  const r = resolveNetworkName({
    networkKey: 'self-hosted',
    selfHostedOfferId: 99,
    selfHostedOffer: null,
  });
  assert.equal(r, 'self-hosted (unknown)');
});

test('resolveNetworkName · null account → unknown', () => {
  assert.equal(resolveNetworkName(null), 'unknown');
});

// ══════════════════════════════ TIER B · hue + icon initials ══════════════════════════════

test('resolveNetworkHue · marketplace impact → impact', () => {
  const r = resolveNetworkHue({ networkKey: 'impact', selfHostedOfferId: null });
  assert.equal(r, 'impact');
});

test('resolveNetworkHue · self-hosted EVER → everbee', () => {
  const r = resolveNetworkHue({
    networkKey: 'self-hosted',
    selfHostedOfferId: 42,
    selfHostedOffer: { projectCode: 'EVER-blotato.com' },
  });
  assert.equal(r, 'everbee');
});

test('resolveNetworkHue · unknown → accent', () => {
  const r = resolveNetworkHue({ networkKey: 'ledgerpal', selfHostedOfferId: null });
  assert.equal(r, 'accent');
});

test('resolveNetworkIconInitials · Impact → Im', () => {
  const r = resolveNetworkIconInitials({ networkKey: 'impact', selfHostedOfferId: null });
  assert.equal(r, 'Im');
});

test('resolveNetworkIconInitials · unknown → first 2 upcased', () => {
  const r = resolveNetworkIconInitials({ networkKey: 'zzzz', selfHostedOfferId: null });
  assert.equal(r, 'ZZ');
});

// ══════════════════════════════ TIER C · group ══════════════════════════════

test('groupAccountsByResolvedNetwork · variant casing collapses', () => {
  const groups = groupAccountsByResolvedNetwork([
    { id: 1, networkKey: 'impact', selfHostedOfferId: null },
    { id: 2, networkKey: 'IMPACT', selfHostedOfferId: null },
    { id: 3, networkKey: 'Impact', selfHostedOfferId: null },
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].displayName, 'Impact');
  assert.equal(groups[0].accounts.length, 3);
});

test('groupAccountsByResolvedNetwork · self-hosted EVER merges into Everbee group', () => {
  const groups = groupAccountsByResolvedNetwork([
    { id: 1, networkKey: 'everbee', selfHostedOfferId: null },
    { id: 2, networkKey: 'self-hosted', selfHostedOfferId: 42, selfHostedOffer: { projectCode: 'EVER-blotato.com' } },
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].displayName, 'Everbee');
  assert.equal(groups[0].accounts.length, 2);
});

test('groupAccountsByResolvedNetwork · preserves first-occurrence order', () => {
  const groups = groupAccountsByResolvedNetwork([
    { id: 1, networkKey: 'cj', selfHostedOfferId: null },
    { id: 2, networkKey: 'impact', selfHostedOfferId: null },
    { id: 3, networkKey: 'cj', selfHostedOfferId: null },
    { id: 4, networkKey: 'shareasale', selfHostedOfferId: null },
  ]);
  assert.deepEqual(groups.map((g) => g.displayName), ['CJ Affiliate', 'Impact', 'ShareASale']);
});

test('groupAccountsByResolvedNetwork · empty array → empty groups (no accidental empty tab)', () => {
  const groups = groupAccountsByResolvedNetwork([]);
  assert.equal(groups.length, 0);
});
