// kt-money-network-resolver-taxonomy-priority (K-MONEY-GRAIN · kỳ 4 · α · 2026-09-20)
//
// HF-Bug1 taxonomy priority (Cách B · Master 6 phán):
//   Self-hosted rows resolve to network name using PRIORITY:
//     1 · selfHostedOffer.affiliateNetwork (explicit taxonomy) when non-empty
//     2 · deriveNetworkFromProjectCode(projectCode) prefix fallback
//   Marketplace rows keep networkKey verbatim.
//   Hue and iconInitials must follow the same priority chain (E15 invariant).
//
// Anchor kỳ 3 baseline: kt-app-network-resolver.test.mjs is preserved.
// This file locks the NEW invariant that priority 1 wins over priority 2.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveNetworkName,
  resolveNetworkHue,
  resolveNetworkIconInitials,
  groupAccountsByResolvedNetwork,
} from '../src/lib/affiliate-account/network-resolver.mjs';

// ══════════════════ TIER A · resolveNetworkName priority ══════════════════

test('resolveNetworkName · Priority 1 · explicit affiliateNetwork wins over EVER prefix', () => {
  const r = resolveNetworkName({
    networkKey: 'self-hosted',
    selfHostedOfferId: 42,
    selfHostedOffer: { projectCode: 'EVER-blotato.com', affiliateNetwork: 'Rewardful' },
  });
  assert.equal(r, 'Rewardful');
});

test('resolveNetworkName · Priority 1 · explicit affiliateNetwork wins over marketplace-shaped prefix', () => {
  const r = resolveNetworkName({
    networkKey: 'self-hosted',
    selfHostedOfferId: 42,
    selfHostedOffer: { projectCode: 'UPPR-blotato.com', affiliateNetwork: 'Tapfiliate' },
  });
  assert.equal(r, 'Tapfiliate');
});

test('resolveNetworkName · Priority 2 · empty affiliateNetwork falls back to prefix', () => {
  const r = resolveNetworkName({
    networkKey: 'self-hosted',
    selfHostedOfferId: 42,
    selfHostedOffer: { projectCode: 'EVER-blotato.com', affiliateNetwork: '' },
  });
  assert.equal(r, 'Everbee');
});

test('resolveNetworkName · Priority 2 · null affiliateNetwork falls back to prefix', () => {
  const r = resolveNetworkName({
    networkKey: 'self-hosted',
    selfHostedOfferId: 42,
    selfHostedOffer: { projectCode: 'EVER-blotato.com', affiliateNetwork: null },
  });
  assert.equal(r, 'Everbee');
});

test('resolveNetworkName · Priority 2 · missing affiliateNetwork key falls back to prefix', () => {
  const r = resolveNetworkName({
    networkKey: 'self-hosted',
    selfHostedOfferId: 42,
    selfHostedOffer: { projectCode: 'EVER-blotato.com' },
  });
  assert.equal(r, 'Everbee');
});

test('resolveNetworkName · marketplace path unchanged when selfHostedOfferId is null', () => {
  const r = resolveNetworkName({
    networkKey: 'impact',
    selfHostedOfferId: null,
    // Should be ignored — marketplace never reads offer.affiliateNetwork
    selfHostedOffer: { projectCode: 'IGNORED', affiliateNetwork: 'ShouldNotWin' },
  });
  assert.equal(r, 'Impact');
});

// ══════════════════ TIER B · hue + iconInitials cascade ══════════════════

test('resolveNetworkHue · Priority 1 · explicit Rewardful maps to rewardful hue', () => {
  const r = resolveNetworkHue({
    networkKey: 'self-hosted',
    selfHostedOfferId: 42,
    selfHostedOffer: { projectCode: 'EVER-blotato.com', affiliateNetwork: 'Rewardful' },
  });
  assert.equal(r, 'rewardful');
});

test('resolveNetworkHue · Priority 2 · fallback prefix EVER maps to everbee hue', () => {
  const r = resolveNetworkHue({
    networkKey: 'self-hosted',
    selfHostedOfferId: 42,
    selfHostedOffer: { projectCode: 'EVER-blotato.com', affiliateNetwork: null },
  });
  assert.equal(r, 'everbee');
});

test('resolveNetworkIconInitials · Priority 1 · explicit Rewardful maps to Rw initials', () => {
  const r = resolveNetworkIconInitials({
    networkKey: 'self-hosted',
    selfHostedOfferId: 42,
    selfHostedOffer: { projectCode: 'EVER-blotato.com', affiliateNetwork: 'Rewardful' },
  });
  assert.equal(r, 'Rw');
});

test('resolveNetworkIconInitials · Priority 2 · fallback prefix EVER maps to Ev initials', () => {
  const r = resolveNetworkIconInitials({
    networkKey: 'self-hosted',
    selfHostedOfferId: 42,
    selfHostedOffer: { projectCode: 'EVER-blotato.com' },
  });
  assert.equal(r, 'Ev');
});

// ══════════════════ TIER C · grouping picks up priority ══════════════════

test('groupAccountsByResolvedNetwork · Priority 1 rows group under explicit provider', () => {
  const groups = groupAccountsByResolvedNetwork([
    { id: 1, networkKey: 'rewardful', selfHostedOfferId: null },
    {
      id: 2,
      networkKey: 'self-hosted',
      selfHostedOfferId: 42,
      selfHostedOffer: { projectCode: 'EVER-blotato.com', affiliateNetwork: 'Rewardful' },
    },
  ]);
  assert.equal(groups.length, 1, 'both rows collapse to Rewardful group');
  assert.equal(groups[0].displayName, 'Rewardful');
  assert.equal(groups[0].accounts.length, 2);
});

test('groupAccountsByResolvedNetwork · same offer prefix but different taxonomy splits groups', () => {
  const groups = groupAccountsByResolvedNetwork([
    {
      id: 1,
      networkKey: 'self-hosted',
      selfHostedOfferId: 42,
      selfHostedOffer: { projectCode: 'EVER-a.com', affiliateNetwork: 'Rewardful' },
    },
    {
      id: 2,
      networkKey: 'self-hosted',
      selfHostedOfferId: 43,
      selfHostedOffer: { projectCode: 'EVER-b.com', affiliateNetwork: 'Tapfiliate' },
    },
    {
      id: 3,
      networkKey: 'self-hosted',
      selfHostedOfferId: 44,
      selfHostedOffer: { projectCode: 'EVER-c.com' /* affiliateNetwork null → prefix fallback */ },
    },
  ]);
  assert.equal(groups.length, 3, 'Rewardful · Tapfiliate · Everbee');
  const names = groups.map((g) => g.displayName).sort();
  assert.deepEqual(names, ['Everbee', 'Rewardful', 'Tapfiliate']);
});
