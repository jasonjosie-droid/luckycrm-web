// K-ADS-SCANNER-HF-β · CP-6 · D367 · Owner-detection port shape guard.
//
// LKCRM already carried a port of the Extension owner-detection heuristic at
// `src/lib/detectors/owner.ts`. HF-β formalises that as the D367 anchor and
// extends it with a boolean `detectOwner` wrapper + `DEFAULT_THRESHOLDS`
// export mirroring Extension DEFAULT_SETTINGS. Behaviour parity is asserted
// structurally here — Node's ESM .mjs runner can't `import` a .ts file
// (Ⓜ4b HF-α precedent), so we source-truth grep the constants + anchor rule
// + threshold values instead of running fixtures side-by-side.
//
// SOURCE  : K:/CBC/CODE/LuckyAds/luckyads-extension/lib/core.js L138-280
// EXT-SHA : a3662b9151ce42443e5a5f8427df0b2bfeca01e4

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const OWNER = join(ROOT, 'src', 'lib', 'detectors', 'owner.ts');

const src = readFileSync(OWNER, 'utf8');

test('D367 · owner.ts carries provenance header (SOURCE + EXT-SHA + P6-02)', () => {
  assert.match(src, /K:\/CBC\/CODE\/LuckyAds\/luckyads-extension\/lib\/core\.js/, 'SOURCE path cited');
  assert.match(src, /EXT-SHA\s*:\s*a3662b9151ce42443e5a5f8427df0b2bfeca01e4/, 'EXT-SHA pinned');
  assert.match(src, /P6-02/, 'P6-02 exception noted');
});

test('D367 · Anchor rule matches Extension source: score ≥ 70 AND (tokenAnchor || fullSimAnchor)', () => {
  // The single line encoding the gate is the whole safety net — if it drifts
  // the classifier flags every affiliate on the brand name.
  assert.match(src, /const anchored\s*=\s*tokenAnchor\s*\|\|\s*fullSimAnchor/, 'anchored derived from token OR fullSim');
  assert.match(src, /const isOwner\s*=\s*anchored\s*&&\s*score\s*>=\s*70/, 'isOwner requires anchor AND score ≥ 70');
});

test('D367 · Signal weights match Extension (tokenAnchor 50 · fullSimAnchor 45 · jaccard 15/8 · imageOrVideo 18 · manyCreatives 10 · longRunning 8)', () => {
  const pairs = [
    [/tokenAnchor\b[\s\S]{0,120}score\s*\+=\s*50/, 'tokenAnchor +50'],
    [/fullSimAnchor\b[\s\S]{0,120}score\s*\+=\s*45/, 'fullSimAnchor +45'],
    [/jaccard\s*>=\s*0\.55[\s\S]{0,120}score\s*\+=\s*15/, 'jaccardStrong +15 at ≥0.55'],
    [/jaccard\s*>=\s*0\.40[\s\S]{0,120}score\s*\+=\s*8/, 'jaccardWeak +8 at ≥0.40'],
    [/hasImageOrVideo\b[\s\S]{0,120}score\s*\+=\s*18/, 'imageOrVideo +18'],
    [/manyCreatives\b[\s\S]{0,120}score\s*\+=\s*10/, 'manyCreatives +10'],
    [/longRunning\b[\s\S]{0,120}score\s*\+=\s*8/, 'longRunning +8'],
  ];
  for (const [re, name] of pairs) {
    assert.match(src, re, `weight drift · ${name}`);
  }
});

test('D367 · Token-anchor guard prevents 3-letter false positives (length ≥ 4 for substring branches)', () => {
  const tokenBlock = src.match(/const tokenAnchor[\s\S]+?\}\);/);
  assert.ok(tokenBlock, 'tokenAnchor derivation block must exist');
  const body = tokenBlock[0];
  assert.match(body, /tok\.length\s*<\s*3/, 'tokens shorter than 3 chars rejected outright');
  assert.match(body, /tok\.length\s*>=\s*4\s*&&\s*brandLabel\.includes\(tok\)/, 'substring branch (name in brand) requires len ≥ 4');
  assert.match(body, /brandLabel\.length\s*>=\s*4\s*&&\s*tok\.includes\(brandLabel\)/, 'substring branch (brand in name) requires len ≥ 4');
});

test('D367 · Full-sim anchor threshold is 0.85 (Extension parity)', () => {
  assert.match(src, /fullSim\s*>=\s*0\.85/, 'fullSim anchor threshold 0.85');
  assert.match(src, /nameCompact\.length\s*>=\s*3\s*&&\s*brandLabel\.length\s*>=\s*3/, 'fullSim guarded against tiny brand labels');
});

test('D367 · detectOwner boolean wrapper exposes the (name, domain, formats, opts) signature', () => {
  const sig = src.match(/export function detectOwner\(([\s\S]*?)\)\s*:\s*boolean/);
  assert.ok(sig, 'detectOwner boolean signature must exist');
  const params = sig[1];
  assert.match(params, /advertiserName\?\s*:\s*string/, 'advertiserName? param');
  assert.match(params, /domain\?\s*:\s*string/, 'domain? param');
  assert.match(params, /formats\?\s*:\s*string\[\]/, 'formats? param');
  assert.match(params, /creativeCount\?\s*:\s*number/, 'opts.creativeCount typed');
  assert.match(params, /daysShown\?\s*:\s*number/, 'opts.daysShown typed');
  assert.match(src, /return detectOwnerSignals\([\s\S]+?\)\.isOwner/, 'wrapper delegates to signals helper');
});

test('D367 · DEFAULT_THRESHOLDS mirrors Extension DEFAULT_SETTINGS (100 · 10 · 30 · 2)', () => {
  const block = src.match(/export const DEFAULT_THRESHOLDS[\s\S]+?\}\s*as const;/);
  assert.ok(block, 'DEFAULT_THRESHOLDS export present');
  const body = block[0];
  assert.match(body, /winnerDays\s*:\s*100\b/, 'winnerDays default 100');
  assert.match(body, /vipAds\s*:\s*10\b/, 'vipAds default 10');
  assert.match(body, /vipDays\s*:\s*30\b/, 'vipDays default 30');
  assert.match(body, /vipMinActiveAdvertisers\s*:\s*2\b/, 'vipMinActiveAdvertisers default 2');
});
