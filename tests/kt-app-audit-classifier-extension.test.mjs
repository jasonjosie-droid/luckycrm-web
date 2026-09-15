// kt-app-audit-classifier-extension (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)
//
// Verifies the classifier extension for kỳ 3 profile+account audit rows:
//   TIER A · truc branches
//     - PROFILE.* alias (dual-accept with AFFILIATE_PROFILE.*)
//     - ACCOUNT.* + AFFILIATE_NETWORK_ACCOUNT.* → 'profile' trục
//     - PROFILE.HANDOVER / PROFILE.RETURN → 'overview'
//   TIER B · composite target extractor
//     - `profileCode + networkKey` composite for ACCOUNT.* + PROFILE.NETWORK_ACCOUNT.*
//       + PROFILE.PARTICIPATION.* actions
//   TIER C · password mask short-circuit
//     - isPasswordMaskedAction returns true for ACCOUNT.PASSWORD_*
//     - classifyAuditRow.passwordMasked reflects the mask
//     - classify.changeFrom / changeTo are NULL for password-masked rows
//       (even when meta carries before/after — writer regression insulation)
//     - target renders masked when profileCode/networkKey unavailable

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAuditRow,
  isPasswordMaskedAction,
} from '../src/lib/audit/offer-history.mjs';

// ═══════════════════════════════ TIER A ═══════════════════════════════

test('classifier · PROFILE.HANDOVER → overview (kỳ 3 alias)', () => {
  const r = classifyAuditRow({ action: 'PROFILE.HANDOVER' });
  assert.equal(r.trục, 'overview');
});

test('classifier · PROFILE.RETURN → overview (kỳ 3 alias)', () => {
  const r = classifyAuditRow({ action: 'PROFILE.RETURN' });
  assert.equal(r.trục, 'overview');
});

test('classifier · PROFILE.UPDATE → profile (kỳ 3 alias)', () => {
  const r = classifyAuditRow({ action: 'PROFILE.UPDATE' });
  assert.equal(r.trục, 'profile');
});

test('classifier · AFFILIATE_PROFILE.UPDATE → profile (legacy dual-accept)', () => {
  const r = classifyAuditRow({ action: 'AFFILIATE_PROFILE.UPDATE' });
  assert.equal(r.trục, 'profile');
});

test('classifier · ACCOUNT.CREATE → profile (kỳ 3 branch)', () => {
  const r = classifyAuditRow({ action: 'ACCOUNT.CREATE' });
  assert.equal(r.trục, 'profile');
});

test('classifier · AFFILIATE_NETWORK_ACCOUNT.UPDATE → profile (kỳ 1/2 legacy)', () => {
  const r = classifyAuditRow({ action: 'AFFILIATE_NETWORK_ACCOUNT.UPDATE' });
  assert.equal(r.trục, 'profile');
});

// ═══════════════════════════════ TIER B ═══════════════════════════════

test('classifier · composite target profileCode·networkKey (ACCOUNT.*)', () => {
  const r = classifyAuditRow({
    action: 'ACCOUNT.UPDATE',
    metaJson: JSON.stringify({ profileCode: 'NVMINH-01', networkKey: 'impact' }),
  });
  assert.equal(r.target, 'NVMINH-01 · impact');
});

test('classifier · composite target for AFFILIATE_NETWORK_ACCOUNT.*', () => {
  const r = classifyAuditRow({
    action: 'AFFILIATE_NETWORK_ACCOUNT.UPDATE',
    metaJson: JSON.stringify({ profileCode: 'TTBINH-01', networkKey: 'everbee' }),
  });
  assert.equal(r.target, 'TTBINH-01 · everbee');
});

test('classifier · composite falls back to profileCode alone when networkKey missing', () => {
  const r = classifyAuditRow({
    action: 'ACCOUNT.UPDATE',
    metaJson: JSON.stringify({ profileCode: 'NVMINH-01' }),
  });
  // Falls back to targetOf legacy scan · profileCode key wins
  assert.equal(r.target, 'NVMINH-01');
});

// ═══════════════════════════════ TIER C · password mask ═══════════════════════════════

test('isPasswordMaskedAction · true for ACCOUNT.PASSWORD_REVEAL', () => {
  assert.equal(isPasswordMaskedAction('ACCOUNT.PASSWORD_REVEAL'), true);
});

test('isPasswordMaskedAction · true for AFFILIATE_NETWORK_ACCOUNT.PASSWORD_SET (legacy)', () => {
  assert.equal(isPasswordMaskedAction('AFFILIATE_NETWORK_ACCOUNT.PASSWORD_SET'), true);
});

test('isPasswordMaskedAction · false for regular ACCOUNT.UPDATE', () => {
  assert.equal(isPasswordMaskedAction('ACCOUNT.UPDATE'), false);
});

test('classifier · passwordMasked flag set for password-* rows', () => {
  const r = classifyAuditRow({ action: 'ACCOUNT.PASSWORD_REVEAL' });
  assert.equal(r.passwordMasked, true);
});

test('classifier · passwordMasked flag false for non-password rows', () => {
  const r = classifyAuditRow({ action: 'ACCOUNT.UPDATE' });
  assert.equal(r.passwordMasked, false);
});

test('classifier · password-masked change pair is NULL even if meta carries before/after (writer regression insulation)', () => {
  const r = classifyAuditRow({
    action: 'ACCOUNT.PASSWORD_SET',
    metaJson: JSON.stringify({ before: 'old-plaintext', after: 'new-plaintext' }),
  });
  assert.equal(r.changeFrom, null);
  assert.equal(r.changeTo, null);
  assert.equal(r.passwordMasked, true);
});

test('classifier · password action target prefers profileCode·networkKey composite', () => {
  const r = classifyAuditRow({
    action: 'ACCOUNT.PASSWORD_REVEAL',
    metaJson: JSON.stringify({ profileCode: 'NVMINH-01', networkKey: 'impact' }),
  });
  assert.equal(r.target, 'NVMINH-01 · impact');
});

test('classifier · password action target masks when profileCode absent', () => {
  const r = classifyAuditRow({ action: 'ACCOUNT.PASSWORD_REVEAL' });
  assert.equal(r.target, '••• (password action)');
});
