// kt-app-provider-map (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)
//
// Verifies D309-whitelist registry integrity:
//   - NETWORK_PROVIDER_MAP is frozen (mutation attempts throw in strict mode)
//   - seed 7 providers present with { displayName, hueSlug, iconInitials } triple
//   - hueSlug values match `--aac-net-*` CSS var slugs
//   - deriveNetworkFromProjectCode + deriveNetworkKeyFromProjectCode + isKnownNetworkKey
//   - hueSlugForNetworkKey + iconInitialsForNetworkKey fallbacks

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NETWORK_PROVIDER_MAP,
  PROJECT_CODE_PREFIX_TO_PROVIDER,
  deriveNetworkFromProjectCode,
  deriveNetworkKeyFromProjectCode,
  isKnownNetworkKey,
  hueSlugForNetworkKey,
  iconInitialsForNetworkKey,
} from '../src/lib/affiliate-account/network-provider-map.mjs';

// ══════════════════════════ Registry integrity ══════════════════════════

test('NETWORK_PROVIDER_MAP · frozen at top level', () => {
  assert.equal(Object.isFrozen(NETWORK_PROVIDER_MAP), true);
});

test('NETWORK_PROVIDER_MAP · seed 7 providers present', () => {
  const keys = Object.keys(NETWORK_PROVIDER_MAP).sort();
  assert.deepEqual(keys, [
    'cj', 'everbee', 'goaffpro', 'impact', 'rewardful', 'shareasale', 'uppromote',
  ]);
});

test('NETWORK_PROVIDER_MAP · each entry has triple {displayName, hueSlug, iconInitials}', () => {
  for (const [key, entry] of Object.entries(NETWORK_PROVIDER_MAP)) {
    assert.equal(typeof entry.displayName, 'string', `${key}.displayName`);
    assert.equal(typeof entry.hueSlug, 'string', `${key}.hueSlug`);
    assert.equal(typeof entry.iconInitials, 'string', `${key}.iconInitials`);
    assert.equal(entry.iconInitials.length, 2, `${key}.iconInitials must be 2 chars`);
  }
});

test('NETWORK_PROVIDER_MAP · hueSlug matches --aac-net-* CSS var convention', () => {
  // Slugs are lowercased single-word (no spaces, no hyphens)
  for (const [key, entry] of Object.entries(NETWORK_PROVIDER_MAP)) {
    assert.match(entry.hueSlug, /^[a-z]+$/, `${key} hueSlug must be lowercase alpha`);
  }
});

// ══════════════════════════ deriveNetworkFromProjectCode ══════════════════════════

test('deriveNetworkFromProjectCode · EVER-* → Everbee', () => {
  assert.equal(deriveNetworkFromProjectCode('EVER-blotato.com'), 'Everbee');
});

test('deriveNetworkFromProjectCode · UPPR-* → UpPromote', () => {
  assert.equal(deriveNetworkFromProjectCode('UPPR-tool.io'), 'UpPromote');
});

test('deriveNetworkFromProjectCode · unknown prefix → fallback string', () => {
  assert.equal(deriveNetworkFromProjectCode('ZZZZ-mystery'), 'ZZZZ (self-hosted)');
});

test('deriveNetworkFromProjectCode · empty/null → unknown fallback', () => {
  assert.equal(deriveNetworkFromProjectCode(''), 'self-hosted (unknown)');
  assert.equal(deriveNetworkFromProjectCode(null), 'self-hosted (unknown)');
  assert.equal(deriveNetworkFromProjectCode(undefined), 'self-hosted (unknown)');
});

// ══════════════════════════ deriveNetworkKeyFromProjectCode ══════════════════════════

test('deriveNetworkKeyFromProjectCode · EVER-* → everbee (writer guard target)', () => {
  assert.equal(deriveNetworkKeyFromProjectCode('EVER-blotato.com'), 'everbee');
});

test('deriveNetworkKeyFromProjectCode · unknown prefix → lowercased prefix', () => {
  assert.equal(deriveNetworkKeyFromProjectCode('ZZZZ-mystery'), 'zzzz');
});

test('deriveNetworkKeyFromProjectCode · empty/null → self-hosted fallback', () => {
  assert.equal(deriveNetworkKeyFromProjectCode(null), 'self-hosted');
  assert.equal(deriveNetworkKeyFromProjectCode(''), 'self-hosted');
});

// ══════════════════════════ isKnownNetworkKey (writer guard) ══════════════════════════

test('isKnownNetworkKey · registered keys → true', () => {
  assert.equal(isKnownNetworkKey('impact'), true);
  assert.equal(isKnownNetworkKey('IMPACT'), true); // case-insensitive
  assert.equal(isKnownNetworkKey('cj'), true);
});

test('isKnownNetworkKey · literal "self-hosted" placeholder → false (D441 GUARD)', () => {
  assert.equal(isKnownNetworkKey('self-hosted'), false);
});

test('isKnownNetworkKey · unknown/empty/null → false', () => {
  assert.equal(isKnownNetworkKey('random'), false);
  assert.equal(isKnownNetworkKey(''), false);
  assert.equal(isKnownNetworkKey(null), false);
  assert.equal(isKnownNetworkKey(undefined), false);
});

// ══════════════════════════ hue + icon helpers ══════════════════════════

test('hueSlugForNetworkKey · known → slug', () => {
  assert.equal(hueSlugForNetworkKey('impact'), 'impact');
  assert.equal(hueSlugForNetworkKey('everbee'), 'everbee');
});

test('hueSlugForNetworkKey · unknown → accent fallback', () => {
  assert.equal(hueSlugForNetworkKey('random-key'), 'accent');
  assert.equal(hueSlugForNetworkKey(''), 'accent');
});

test('iconInitialsForNetworkKey · known → registry initials', () => {
  assert.equal(iconInitialsForNetworkKey('cj'), 'Cj');
  assert.equal(iconInitialsForNetworkKey('everbee'), 'Ev');
});

test('iconInitialsForNetworkKey · unknown → first 2 upcased', () => {
  assert.equal(iconInitialsForNetworkKey('mystery'), 'MY');
  assert.equal(iconInitialsForNetworkKey(''), '??');
});
