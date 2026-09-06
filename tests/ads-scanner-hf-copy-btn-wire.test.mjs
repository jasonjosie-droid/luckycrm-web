// K-ADS-SCANNER-HF-α · CP-6 · B1 CopyBtn wiring per Q3(c) all text cells.
//
// Verifies CopyBtn is injected across the 5 view files at text cells, and
// stays OFF for cell classes that are non-copy semantics (checkbox / preview
// image / badge / action button).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DIR = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components');

const adsFlat = readFileSync(join(DIR, 'AdsFlatView.tsx'), 'utf8');
const advertisers = readFileSync(join(DIR, 'AdvertisersAccordionView.tsx'), 'utf8');
const domains = readFileSync(join(DIR, 'DomainsAggView.tsx'), 'utf8');
const sessions = readFileSync(join(DIR, 'SessionsView.tsx'), 'utf8');

const files = { adsFlat, advertisers, domains, sessions };

// ─── Import wiring ────────────────────────────────────────────────────────

test('B1 · every view file imports CopyBtn from @/components/copy/CopyBtn', () => {
  for (const [name, src] of Object.entries(files)) {
    assert.match(
      src,
      /import\s*\{\s*CopyBtn\s*\}\s*from\s*'@\/components\/copy\/CopyBtn'/,
      `${name}: import missing`,
    );
  }
});

// ─── Per-file text-cell coverage ─────────────────────────────────────────

test('B1 · AdsFlatView — CopyBtn on domain (both modes) + advertiser name + traffic + dates + daysRunning', () => {
  assert.match(adsFlat, /<CopyBtn value=\{a\.domain\}/, 'domain CopyBtn');
  assert.match(adsFlat, /<CopyBtn value=\{a\.monthlyVisits\}/, 'traffic CopyBtn');
  assert.match(adsFlat, /<CopyBtn value=\{a\.advertiserName\}/, 'advertiser name CopyBtn');
  assert.match(adsFlat, /<CopyBtn value=\{fmtDateDDMMYYYY\(a\.firstShown\)\}/, 'firstShown CopyBtn');
  assert.match(adsFlat, /<CopyBtn value=\{fmtDateDDMMYYYY\(a\.lastShown\)\}/, 'lastShown CopyBtn');
  assert.match(adsFlat, /<CopyBtn value=\{a\.daysRunning\}/, 'daysRunning CopyBtn');
});

test('B1 · AdvertisersAccordionView — CopyBtn on advertiserId + creatives count + parent lastShown + child dates + daysRunning', () => {
  assert.match(advertisers, /<CopyBtn value=\{adv\.advertiserId\}/, 'parent advertiserId');
  assert.match(advertisers, /<CopyBtn value=\{adv\.creatives\}/, 'parent creatives count');
  assert.match(advertisers, /<CopyBtn value=\{fmtDateDDMMYYYY\(adv\.lastShown\)\}/, 'parent lastShown');
  assert.match(advertisers, /<CopyBtn value=\{fmtDateDDMMYYYY\(ad\.firstShown\)\}/, 'child firstShown');
  assert.match(advertisers, /<CopyBtn value=\{fmtDateDDMMYYYY\(ad\.lastShown\)\}/, 'child lastShown');
  assert.match(advertisers, /<CopyBtn value=\{ad\.daysRunning\}/, 'child daysRunning');
});

test('B1 · DomainsAggView — CopyBtn on domain + creatives + dates', () => {
  assert.match(domains, /<CopyBtn value=\{d\.domain\}/, 'domain');
  assert.match(domains, /<CopyBtn value=\{d\.creatives\}/, 'creatives count');
  assert.match(domains, /<CopyBtn value=\{fmtDateDDMMYYYY\(d\.firstShown\)\}/, 'firstShown');
  assert.match(domains, /<CopyBtn value=\{fmtDateDDMMYYYY\(d\.lastShown\)\}/, 'lastShown');
});

test('B1 · SessionsView — CopyBtn on session id + mode + targets + creatives count + startedAt + duration', () => {
  assert.match(sessions, /<CopyBtn value=\{s\.id\}/, 'session id');
  assert.match(sessions, /<CopyBtn value=\{s\.mode\}/, 'mode');
  assert.match(sessions, /<CopyBtn value=\{`\$\{s\.doneTargets\}\/\$\{s\.totalTargets\}`\}/, 'targets X/Y');
  assert.match(sessions, /<CopyBtn value=\{s\.totalCreatives\}/, 'totalCreatives');
  assert.match(sessions, /<CopyBtn value=\{new Date\(s\.startedAt\)\.toLocaleString\('vi-VN'\)\}/, 'startedAt');
  assert.match(sessions, /<CopyBtn value=\{`\$\{dur\}s`\}/, 'duration');
});

// ─── Excluded cell classes ───────────────────────────────────────────────

test('B1 · CopyBtn NOT injected next to <PreviewCell>, <FormatBadge>, <SessionStatusBadge>, <OpenCreativeBtn> or checkbox <input>', () => {
  const excluded = [
    { pattern: /<PreviewCell[^/]*\/>\s*<CopyBtn/, label: 'PreviewCell' },
    { pattern: /<FormatBadge[^/]*\/>\s*<CopyBtn/, label: 'FormatBadge' },
    { pattern: /<SessionStatusBadge[^/]*\/>\s*<CopyBtn/, label: 'SessionStatusBadge' },
    { pattern: /<OpenCreativeBtn[^/]*\/>\s*<CopyBtn/, label: 'OpenCreativeBtn' },
    { pattern: /type="checkbox"[\s\S]{0,120}<CopyBtn/, label: 'checkbox input' },
  ];
  for (const [name, src] of Object.entries(files)) {
    for (const { pattern, label } of excluded) {
      assert.doesNotMatch(src, pattern, `${name}: unexpected CopyBtn adjacent to ${label}`);
    }
  }
});

// ─── Date null-guard pattern ─────────────────────────────────────────────

test('B1 · date CopyBtn is null-guarded — no CopyBtn rendered when raw ISO is falsy (avoid copying "—")', () => {
  // Anchor on the pattern `{X.firstShown && <CopyBtn …/>}` for AdsFlatView, AdvertisersAccordionView child, DomainsAggView.
  assert.match(adsFlat, /\{a\.firstShown\s*&&\s*<CopyBtn/, 'AdsFlatView firstShown guard');
  assert.match(advertisers, /\{ad\.firstShown\s*&&\s*<CopyBtn/, 'Accordion child firstShown guard');
  assert.match(domains, /\{d\.firstShown\s*&&\s*<CopyBtn/, 'DomainsAgg firstShown guard');
});
