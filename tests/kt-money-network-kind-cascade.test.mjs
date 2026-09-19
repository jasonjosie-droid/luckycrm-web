// kt-money-network-kind-cascade (K-MONEY-GRAIN · kỳ 4 · α · 2026-09-20)
//
// HF-Bug1 · Cách B kind cascade writer at
//   src/lib/affiliate-offers/kind-cascade.mjs :: cascadeNetworkKindOnOfferChange
//
// Case A · same-provider (newNetwork === deriveNetworkFromProjectCode(pc))
//   → cascade='same-provider' · zero rows flipped
// Case B · different provider · cascade='flipped' · rows updated · lineage preserved
// Case C · newNetwork=null · cascade='cleared' · zero rows flipped
// Case D · no-op (oldNetwork === newNetwork) · cascade='noop' · no DB touch

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cascadeNetworkKindOnOfferChange } from '../src/lib/affiliate-offers/kind-cascade.mjs';

/**
 * Build a mock Prisma tx client capturing findMany/updateMany calls.
 * Never touches a real DB — kind-cascade is pure logic + Prisma interface.
 */
function makeMockTx(rows) {
  const calls = { findMany: [], updateMany: [] };
  const tx = {
    affiliateNetworkAccount: {
      async findMany(args) {
        calls.findMany.push(args);
        return rows;
      },
      async updateMany(args) {
        calls.updateMany.push(args);
        return { count: rows.length };
      },
    },
  };
  return { tx, calls };
}

test('Case A · same-provider · newNetwork matches prefix-derived provider → no updateMany', async () => {
  const { tx, calls } = makeMockTx([{ id: 1, networkKey: 'self-hosted', profileId: 10 }]);
  const r = await cascadeNetworkKindOnOfferChange({
    offerId: 42,
    oldNetwork: null,
    newNetwork: 'Everbee',
    projectCode: 'EVER-blotato.com',
    tx,
  });
  assert.equal(r.cascade, 'same-provider');
  assert.equal(r.flipped.length, 0);
  assert.equal(calls.updateMany.length, 0, 'no updateMany · Case A is pure taxonomy set');
  assert.equal(calls.findMany.length, 0, 'no findMany either · early return before scan');
});

test('Case B · flipped · newNetwork ≠ prefix-derived · rows updated · lineage preserved', async () => {
  const rows = [
    { id: 1, networkKey: 'self-hosted', profileId: 10 },
    { id: 2, networkKey: 'self-hosted', profileId: 11 },
  ];
  const { tx, calls } = makeMockTx(rows);
  const r = await cascadeNetworkKindOnOfferChange({
    offerId: 42,
    oldNetwork: 'Everbee',
    newNetwork: 'Rewardful',
    projectCode: 'EVER-blotato.com',
    tx,
  });
  assert.equal(r.cascade, 'flipped');
  assert.equal(r.flipped.length, 2);
  assert.equal(r.flipped[0].accountId, 1);
  assert.equal(r.flipped[0].from, 'self-hosted');
  assert.equal(r.flipped[0].to, 'Rewardful');
  assert.equal(r.flipped[0].profileId, 10);
  // updateMany invoked exactly once · touches only networkKey field
  assert.equal(calls.updateMany.length, 1);
  assert.deepEqual(calls.updateMany[0].where, { selfHostedOfferId: 42 });
  assert.deepEqual(calls.updateMany[0].data, { networkKey: 'Rewardful' });
});

test('Case B · empty affected list · cascade=flipped · flipped=[] · no updateMany', async () => {
  const { tx, calls } = makeMockTx([]);
  const r = await cascadeNetworkKindOnOfferChange({
    offerId: 42,
    oldNetwork: 'Everbee',
    newNetwork: 'Rewardful',
    projectCode: 'EVER-blotato.com',
    tx,
  });
  assert.equal(r.cascade, 'flipped');
  assert.equal(r.flipped.length, 0);
  assert.equal(calls.updateMany.length, 0, 'no rows to update ⇒ no updateMany call');
});

test('Case C · cleared · newNetwork=null → no cascade · no DB touch', async () => {
  const { tx, calls } = makeMockTx([{ id: 1, networkKey: 'Everbee', profileId: 10 }]);
  const r = await cascadeNetworkKindOnOfferChange({
    offerId: 42,
    oldNetwork: 'Everbee',
    newNetwork: null,
    projectCode: 'EVER-blotato.com',
    tx,
  });
  assert.equal(r.cascade, 'cleared');
  assert.equal(r.flipped.length, 0);
  assert.equal(calls.findMany.length, 0);
  assert.equal(calls.updateMany.length, 0);
});

test('Case D · noop · oldNetwork === newNetwork → early return · no DB touch', async () => {
  const { tx, calls } = makeMockTx([{ id: 1, networkKey: 'Everbee', profileId: 10 }]);
  const r = await cascadeNetworkKindOnOfferChange({
    offerId: 42,
    oldNetwork: 'Everbee',
    newNetwork: 'Everbee',
    projectCode: 'EVER-blotato.com',
    tx,
  });
  assert.equal(r.cascade, 'noop');
  assert.equal(r.flipped.length, 0);
  assert.equal(calls.findMany.length, 0);
  assert.equal(calls.updateMany.length, 0);
});

test('Case D · noop · both empty-string / null / whitespace variants normalize to null', async () => {
  const { tx, calls } = makeMockTx([]);
  const r1 = await cascadeNetworkKindOnOfferChange({
    offerId: 42, oldNetwork: '', newNetwork: null, projectCode: 'EVER-x', tx,
  });
  assert.equal(r1.cascade, 'noop', '"" === null after normalize');
  const r2 = await cascadeNetworkKindOnOfferChange({
    offerId: 42, oldNetwork: null, newNetwork: '   ', projectCode: 'EVER-x', tx,
  });
  assert.equal(r2.cascade, 'noop', 'whitespace-only === null after normalize');
  assert.equal(calls.findMany.length, 0);
  assert.equal(calls.updateMany.length, 0);
});
