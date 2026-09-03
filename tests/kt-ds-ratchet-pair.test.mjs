#!/usr/bin/env node
// kt-ds-ratchet-pair · K-DS-GUARD · 0.d ratchet content-pairing fix (MASTER B+ addendum).
//
// Purpose: Ⓜ RED→GREEN for the multiset-consume behaviour of writeBaseline pairing.
//   · Correction 2 (MASTER): the pool must be a MULTISET (Map<content, count>) built
//     from REMOVED entries only, and each paired new entry CONSUMES one count.
//     Consequence: N identical-content new entries can only pair against N removed
//     entries — the (N+1)th is UNPAIRED and refused unless KT_DS_BASELINE_ALLOW_NEW=1.
//   · Correction 2 (also): an entry whose resolved content is empty/null is treated as
//     UNPAIRED, not silently skipped — otherwise a `getContent: () => ''` caller could
//     smuggle in unbounded new entries.
//   · Existing behaviours preserved: bootstrap (prev.size === 0) allows any new entries;
//     exact-key pair (same file:line) needs no content match.
//
// This test writes a temporary baseline file under tests/__baselines__/ with a unique
// prefix so no other test can be affected, and cleans it up in both success and failure
// paths. Runs in default `npm test` mode.

import { writeBaseline, loadBaselineWithContent } from './_lib/ratchet.mjs';
import { existsSync, unlinkSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const TAG = '[kt-ds-ratchet-pair · 0.d]';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..');
const TMP_DIR = resolve(REPO_ROOT, 'tests', '__baselines__');
if (!existsSync(TMP_DIR)) mkdirSync(TMP_DIR, { recursive: true });
const TMP = resolve(TMP_DIR, '_kt-ds-ratchet-pair-tmp.txt');

function cleanup() {
  if (existsSync(TMP)) unlinkSync(TMP);
}
function fail(msg) {
  cleanup();
  console.error(`${TAG} FAIL · ${msg}`);
  process.exit(1);
}

// Fixed content per key so the pool works entirely by content.
const CONTENT = {
  'fake.css:10': ':root { --a: red; }',
  'fake.css:20': ':root { --a: red; }', // identical content to line 10
  'fake.css:30': '.only-me { color: blue; }',
};
const getContent = (e) => CONTENT[e] || '';
const opts = { rootDir: REPO_ROOT, getContent };

cleanup();

// -------------------------------------------------------------------------------------
// Case 1 · bootstrap (prev empty) — any new entries allowed unconditionally.
// -------------------------------------------------------------------------------------
try {
  writeBaseline(TMP, new Set(['fake.css:10']), 'kt-ds-ratchet-pair · 0.d bootstrap', opts);
} catch (err) {
  fail(`bootstrap should accept any new entries, threw: ${err.message}`);
}
{
  const b = loadBaselineWithContent(TMP);
  if (!b.has('fake.css:10') || b.get('fake.css:10') !== CONTENT['fake.css:10']) {
    fail('bootstrap did not persist the entry with its content');
  }
}

// -------------------------------------------------------------------------------------
// Case 2 · pure line shift (removed :10, added :20 with identical content) — ACCEPTED.
// -------------------------------------------------------------------------------------
try {
  writeBaseline(TMP, new Set(['fake.css:20']), 'kt-ds-ratchet-pair · 0.d shift', opts);
} catch (err) {
  fail(`pure line shift should pair (1 removed identical content ↔ 1 new), threw: ${err.message}`);
}

// -------------------------------------------------------------------------------------
// Case 3 · TWO new identical-content entries where prev had ONE removed identical entry
//          — MUST REFUSE (this is the exact G-25b hole 0.d closes).
// -------------------------------------------------------------------------------------
// Reset baseline to a single entry so the multiset pool has count=1 for the content.
cleanup();
writeBaseline(TMP, new Set(['fake.css:10']), 'kt-ds-ratchet-pair · 0.d reset', opts);
let refusedRed3 = false;
try {
  // Remove :10, add TWO new entries with the same content. Old pool: 1 removed
  // identical entry. New identical-content entries needing pair: 2. The 2nd must fail.
  writeBaseline(TMP, new Set(['fake.css:20', 'fake.css:30 · dup:root']), 'kt-ds-ratchet-pair · 0.d red3', {
    rootDir: REPO_ROOT,
    getContent: (e) => {
      if (e === 'fake.css:20') return ':root { --a: red; }';
      if (e === 'fake.css:30 · dup:root') return ':root { --a: red; }';
      return '';
    },
  });
} catch (err) {
  if (/unpaired new entry/.test(err.message)) refusedRed3 = true;
  else fail(`Case 3 threw unexpected message: ${err.message}`);
}
if (!refusedRed3) fail('Case 3 (two identical-content new entries vs one removed) should have been REFUSED but was accepted');

// -------------------------------------------------------------------------------------
// Case 4 · same as 3 but with KT_DS_BASELINE_ALLOW_NEW=1 — ACCEPTED (escape hatch).
// -------------------------------------------------------------------------------------
process.env.KT_DS_BASELINE_ALLOW_NEW = '1';
try {
  writeBaseline(TMP, new Set(['fake.css:20', 'fake.css:40']), 'kt-ds-ratchet-pair · 0.d allow-new', {
    rootDir: REPO_ROOT,
    getContent: (e) => {
      if (e === 'fake.css:20') return ':root { --a: red; }';
      if (e === 'fake.css:40') return ':root { --a: red; }';
      return '';
    },
  });
} catch (err) {
  delete process.env.KT_DS_BASELINE_ALLOW_NEW;
  fail(`Case 4 with ALLOW_NEW=1 should accept, threw: ${err.message}`);
}
delete process.env.KT_DS_BASELINE_ALLOW_NEW;

// -------------------------------------------------------------------------------------
// Case 5 · empty-content new entry — must REFUSE (the smuggle-in via getContent:()=>'').
// -------------------------------------------------------------------------------------
cleanup();
writeBaseline(TMP, new Set(['fake.css:10']), 'kt-ds-ratchet-pair · 0.d reset2', opts);
let refusedRed5 = false;
try {
  writeBaseline(TMP, new Set(['fake.css:10', 'new-empty:1']), 'kt-ds-ratchet-pair · 0.d red5', {
    rootDir: REPO_ROOT,
    getContent: (e) => (e === 'fake.css:10' ? CONTENT['fake.css:10'] : ''),
  });
} catch (err) {
  if (/empty content/.test(err.message)) refusedRed5 = true;
  else fail(`Case 5 threw unexpected message: ${err.message}`);
}
if (!refusedRed5) fail('Case 5 (empty-content new entry) should have been REFUSED but was accepted');

// -------------------------------------------------------------------------------------
// Case 6 · FIX-1 · same file:line key in both prev and current, but content differs
//          because the old content moved to another line. Before FIX-1, prev's :10
//          entry got skipped from the removed pool (hits.has(:10) true) and current's
//          :10 hit got skipped from pairing (prev.has(:10) true = "drift-zero"), so
//          the old content never enters the pool and the current hit with that old
//          content elsewhere has nothing to pair with — REFUSE. After FIX-1, the
//          exact-key branches ALSO compare normalized content; on mismatch, prev's
//          content enters the pool and current's hit needs content-pairing like any
//          other. SOURCE: MASTER phán ca 10 · STOP #6 (rebase onto fca0e0c · g23).
// -------------------------------------------------------------------------------------
cleanup();
// Setup: baseline has :10 with content X and :20 with content Y.
writeBaseline(
  TMP,
  new Set(['fake.css:10', 'fake.css:20']),
  'kt-ds-ratchet-pair · FIX-1 reset',
  { rootDir: REPO_ROOT, getContent: (e) => (e === 'fake.css:10' ? 'z-index: X;' : 'z-index: Y;') },
);
// Current hits: :10 and :30 (line :20 no longer contains a hit at all).
// Content at :10 is now Y (moved up), content at :30 is now X (moved down).
try {
  writeBaseline(
    TMP,
    new Set(['fake.css:10', 'fake.css:30']),
    'kt-ds-ratchet-pair · FIX-1 same-key-diff-content',
    {
      rootDir: REPO_ROOT,
      getContent: (e) => {
        if (e === 'fake.css:10') return 'z-index: Y;';
        if (e === 'fake.css:30') return 'z-index: X;';
        return '';
      },
    },
  );
} catch (err) {
  fail(`Case 6 · FIX-1 should PAIR (same-key diff-content · both contents in pool via new logic), threw: ${err.message}`);
}
{
  const b = loadBaselineWithContent(TMP);
  if (!b.has('fake.css:10') || b.get('fake.css:10') !== 'z-index: Y;') {
    fail('Case 6 · FIX-1 · :10 should now hold content Y (the shifted content)');
  }
  if (!b.has('fake.css:30') || b.get('fake.css:30') !== 'z-index: X;') {
    fail('Case 6 · FIX-1 · :30 should now hold content X (the shifted content)');
  }
}

cleanup();
console.log(`${TAG} PASS · 6 cases: bootstrap · line-shift · multiset REFUSE · ALLOW_NEW override · empty-content REFUSE · FIX-1 same-key-diff-content PAIR`);
process.exit(0);
