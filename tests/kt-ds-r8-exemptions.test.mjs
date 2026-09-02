#!/usr/bin/env node
// kt-ds-r8-exemptions · K-DS-GUARD (KHUNG) · R8 · D329
//
// SOURCE: §DS-3 BỔ SUNG table row R8 · D329 (make every guard exemption carry an
// executable verify) · UI_LAW §6 NỢ-02 · tests/_lib/exemptions.mjs.
//
// LUẬT (R8): Every guard that carries exemptions MUST declare them as
// `export const EXEMPTIONS = [{ id, condition, verify }, ...]` AND call
// `assertExemptions(EXEMPTIONS, { label })` exactly once so the shared runner
// checks every verify(). A guard that declares EXEMPTIONS but never calls the
// runner is the "prose deferral" D329 exists to forbid — visible in the file,
// invisible at test time. Symmetrically, a guard that calls the runner without
// declaring EXEMPTIONS is dead code.
//
// This test is a META-GUARD: it scans other kt-ds-* files for the two symbols
// and asserts they either BOTH appear or NEITHER appears. It does NOT run other
// guards' verify() functions — each guard runs its own via assertExemptions on
// its own test run. R8 catches the SHAPE gap, not the runtime state.
//
// Ⓜ RED→GREEN:
//   RED   · in any kt-ds-*.test.mjs, add `export const EXEMPTIONS = [{ id: 'x', condition: 'y', verify: () => true }];`
//         · but DO NOT add `assertExemptions(EXEMPTIONS, ...)`
//         · run test → EXIT 1 naming the file
//   GREEN · add the assertExemptions() call OR remove the EXEMPTIONS block
//         · run again → EXIT 0

import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';
import { stripComments } from './_lib/strip-comments.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const TESTS_DIR = __dirname;
const TAG = '[kt-ds-r8-exemptions · R8 · D329]';

// Scan every kt-ds-*.test.mjs file (excluding this one and the derivation ledger's own tag)
const scanFiles = readdirSync(TESTS_DIR)
  .filter((f) => f.startsWith('kt-ds-') && f.endsWith('.test.mjs') && f !== 'kt-ds-r8-exemptions.test.mjs');

const RX_EXPORT   = /\bexport\s+const\s+EXEMPTIONS\s*=/;
const RX_ASSERT   = /\bassertExemptions\s*\(/;

const failures = [];
const passes = [];
for (const f of scanFiles) {
  const raw = readFileSync(join(TESTS_DIR, f), 'utf8');
  // Strip comments so a demonstration in a block comment doesn't count
  const src = stripComments(raw);
  const hasExport = RX_EXPORT.test(src);
  const hasAssert = RX_ASSERT.test(src);
  if (hasExport && !hasAssert) {
    failures.push(
      `${f} · declares EXEMPTIONS but does NOT call assertExemptions(EXEMPTIONS, {label}) — `
      + `the "prose deferral" D329 exists to forbid.`,
    );
  } else if (!hasExport && hasAssert) {
    failures.push(
      `${f} · calls assertExemptions(...) but declares no EXEMPTIONS — dead code, remove the call.`,
    );
  } else {
    passes.push(`${f} · ${hasExport ? 'exemptions + runner' : 'no exemptions (ok)'}`);
  }
}

// R8 itself has no exemptions.
export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · self EXEMPTIONS check: ${err.message}`);
  process.exit(1);
}

if (failures.length === 0) {
  console.log(`${TAG} PASS · scanned ${scanFiles.length} kt-ds-* file · every EXEMPTIONS is paired with assertExemptions runner`);
  process.exit(0);
}
console.error(`\n${TAG} FAIL · ${failures.length} R8 · D329 violation(s):`);
for (const f of failures) console.error(`  · ${f}`);
console.error(`
${TAG} D329: every guard exemption MUST carry a runnable verify().
Pairing rule (this test): if a guard file declares \`export const EXEMPTIONS = [...]\`,
it MUST also call \`assertExemptions(EXEMPTIONS, { label: '...' })\` so the shared runner
checks each verify(). Prose-only exemptions (comments describing why something is skipped)
without a runnable check are exactly the drift D329 was written to block.
`);
process.exit(1);
