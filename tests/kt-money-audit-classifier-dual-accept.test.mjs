// kt-money-audit-classifier-dual-accept (K-MONEY-GRAIN · kỳ 4 · α · 2026-09-20)
//
// K-AUDIT-META-V2 · classifier dual-accept extension at
//   src/lib/audit/offer-history.mjs :: classifyAuditRow
//
// Reader emits `structuredKind` / `structuredDelta` / `structuredBefore` /
// `structuredAfter` fields when metaJson carries a `kind: <string>` payload
// emitted by the V2 writer. Legacy rows (freeform meta) keep structured*
// fields null · existing changeFrom/changeTo/deltaUsd/target extractors fire
// unchanged. Password-mask short-circuit is preserved across both shapes.
//
// AFFILIATE_OFFER.* → 'overview' trục (kỳ 4 α · dual-accept alongside OFFER.*)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAuditRow,
  isPasswordMaskedAction,
} from '../src/lib/audit/offer-history.mjs';

// ═════════════════════════ TIER A · structured meta path ═════════════════════════

test('structured · PROFILE.CREATE · kind=PROFILE surfaces on classified row', () => {
  const row = classifyAuditRow({
    action: 'AFFILIATE_PROFILE.CREATE',
    metaJson: JSON.stringify({
      kind: 'PROFILE',
      after: { profileCode: 'TTBINH-01', fullName: 'Tran Thi Binh' },
      profileCode: 'TTBINH-01',
    }),
  });
  assert.equal(row.structuredKind, 'PROFILE');
  assert.deepEqual(row.structuredAfter, { profileCode: 'TTBINH-01', fullName: 'Tran Thi Binh' });
  assert.equal(row.trục, 'profile');
});

test('structured · delta[0] populates changeFrom / changeTo', () => {
  const row = classifyAuditRow({
    action: 'AFFILIATE_PROFILE.HANDOVER',
    metaJson: JSON.stringify({
      kind: 'PROFILE',
      delta: [{ field: 'ownerUserId', before: 12, after: 34 }],
      profileCode: 'TTBINH-01',
    }),
  });
  assert.equal(row.structuredKind, 'PROFILE');
  assert.equal(row.structuredDelta.length, 1);
  assert.equal(row.structuredDelta[0].field, 'ownerUserId');
  assert.equal(row.changeFrom, '12');
  assert.equal(row.changeTo, '34');
  assert.equal(row.trục, 'overview'); // HANDOVER → overview
});

test('structured · AFFILIATE_OFFER.NETWORK_CHANGED_CASCADE routes to overview trục', () => {
  const row = classifyAuditRow({
    action: 'AFFILIATE_OFFER.NETWORK_CHANGED_CASCADE',
    metaJson: JSON.stringify({
      kind: 'OFFER',
      delta: [{ field: 'affiliateNetwork', before: 'Everbee', after: 'Rewardful' }],
      offerId: 42,
      cascadedAccountIds: [1, 2],
    }),
  });
  assert.equal(row.trục, 'overview');
  assert.equal(row.structuredKind, 'OFFER');
  assert.equal(row.changeFrom, 'Everbee');
  assert.equal(row.changeTo, 'Rewardful');
});

test('structured · extras spread at top level · target extractor still finds profileCode', () => {
  // structured-meta.mjs spreads extras at meta root · legacy targetOf() still
  // picks up meta.profileCode via existing key scan.
  const row = classifyAuditRow({
    action: 'ACCOUNT.CREATE',
    metaJson: JSON.stringify({
      kind: 'NETWORK_ACCOUNT',
      after: { networkKey: 'Rewardful', profileId: 2 },
      profileCode: 'TTBINH-01',
      networkKey: 'Rewardful',
    }),
  });
  assert.equal(row.target, 'TTBINH-01 · Rewardful', 'composite target from extras spread');
});

// ═════════════════════════ TIER B · legacy dual-accept ═════════════════════════

test('legacy · no kind in metaJson · structured fields null · legacy fields still work', () => {
  const row = classifyAuditRow({
    action: 'AFFILIATE_PROFILE.UPDATE',
    metaJson: JSON.stringify({
      profileCode: 'TTBINH-01',
      before: 'x',
      after: 'y',
    }),
  });
  assert.equal(row.structuredKind, null);
  assert.deepEqual(row.structuredDelta, []);
  assert.equal(row.structuredBefore, null);
  assert.equal(row.structuredAfter, null);
  // Legacy changeOf() heuristic picks up `before/after` pair
  assert.equal(row.changeFrom, 'x');
  assert.equal(row.changeTo, 'y');
});

test('legacy · null metaJson · structured null · classifier stable', () => {
  const row = classifyAuditRow({
    action: 'AFFILIATE_PROFILE.UPDATE',
    metaJson: null,
  });
  assert.equal(row.structuredKind, null);
  assert.deepEqual(row.structuredDelta, []);
  assert.equal(row.changeFrom, null);
  assert.equal(row.changeTo, null);
});

test('legacy · malformed JSON metaJson · classifier does not throw', () => {
  const row = classifyAuditRow({
    action: 'AFFILIATE_PROFILE.UPDATE',
    metaJson: 'this is not JSON',
  });
  assert.equal(row.structuredKind, null);
  assert.equal(row.trục, 'profile');
});

// ═════════════════════════ TIER C · password mask short-circuit ═════════════════════════

test('password mask · ACCOUNT.PASSWORD_REVEAL · structured row · changeFrom/To null · flag true', () => {
  assert.equal(isPasswordMaskedAction('ACCOUNT.PASSWORD_REVEAL'), true);
  const row = classifyAuditRow({
    action: 'ACCOUNT.PASSWORD_REVEAL',
    metaJson: JSON.stringify({
      kind: 'ACCOUNT',
      delta: [{ field: 'passwordEnc', before: 'PLAIN-BEFORE', after: 'PLAIN-AFTER' }],
      profileCode: 'TTBINH-01',
      networkKey: 'Rewardful',
      passwordMasked: true,
    }),
  });
  assert.equal(row.passwordMasked, true);
  // Even though delta[0] carries a plaintext value (writer regression scenario),
  // classifier MUST short-circuit change display to null (D104 discipline).
  assert.equal(row.changeFrom, null);
  assert.equal(row.changeTo, null);
});

test('password mask · legacy row · same short-circuit', () => {
  const row = classifyAuditRow({
    action: 'ACCOUNT.PASSWORD_ROTATE',
    metaJson: JSON.stringify({ before: 'x', after: 'y' }),
  });
  assert.equal(row.passwordMasked, true);
  assert.equal(row.changeFrom, null);
  assert.equal(row.changeTo, null);
});

// ═════════════════════════ TIER D · dual-accept prefix table preserved ═════════════════════════

test('classifier · dual-accept prefix table · both AFFILIATE_ and short forms route', () => {
  const pairs = [
    ['PROFILE.CREATE',                           'profile'],
    ['AFFILIATE_PROFILE.CREATE',                 'profile'],
    ['ACCOUNT.CREATE',                           'profile'],
    ['AFFILIATE_NETWORK_ACCOUNT.CREATE',         'profile'],
    ['PARTICIPATION.CREATE',                     'profile'],
    ['PROFILE.HANDOVER',                         'overview'],
    ['AFFILIATE_PROFILE.HANDOVER',               'overview'],
    ['OFFER.UPDATE',                             'overview'],
    ['AFFILIATE_OFFER.NETWORK_CHANGED_CASCADE',  'overview'],
    ['REFLINK.CREATE',                           'ads'],
    ['COMMISSION.CREATE',                        'commission'],
    ['TOPUP.CREATE',                             'cashflow'],
    ['CAMPAIGN.CREATE',                          'ads'],
  ];
  for (const [action, want] of pairs) {
    const r = classifyAuditRow({ action });
    assert.equal(r.trục, want, `${action} → ${want}`);
  }
});
