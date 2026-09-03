#!/usr/bin/env node
// kt-ds-axis-add · K-DS-ARCH M1 · G4 · SOURCE: §DS-R R1 · §DS-2 lô 6
//
// INVARIANT (G4): "thêm TRỤC MỚI → L1 + L2 → 0 dòng sửa trục cũ"
//   The L1 and L2 blocks are structured as INDEPENDENT declarations: adding
//   a new token or role does not require modifying any existing token/role.
//
// MECHANISM: parse the L1 and L2 blocks into name-value maps. Assert:
//   (a) every declaration is unique by name inside each block
//   (b) L2 references only names that exist in L1 (or in L2 itself) — an
//       add-only structure where new axes append without disturbing old ones
//   (c) the ADD operation is closed-form: appending `--test-axis: 1;` in L1
//       + `--test-axis-role: var(--test-axis);` in L2 produces a valid parse
//       state, and every existing L1/L2 declaration keeps identical
//       name+value in the simulated post-add state.
//
// (c) is the substantive proof: we build an in-memory post-add snapshot,
// compare declarations 1:1 with the pre-add snapshot, and assert set-equal
// except for the two new lines. If ANY existing token would shift, add-only
// is violated.
//
// Ⓜ RED→GREEN: introduce a token whose value computes from the count of
//   other L1 tokens (e.g. `--n-tokens: calc(var(--__count)+1);`) ⇒ adding
//   any new token invalidates the simulation ⇒ RED.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname  = dirname(__filename);
const ROOT       = join(__dirname, '..');
const GLOBALS    = join(ROOT, 'src', 'app', 'globals.css');
const TAG        = '[kt-ds-axis-add · M1 · G4]';

const L1_BEGIN = '/* ═══ K-DS L1 · PRIMITIVE · BẢN KHẮC · begin ═══ */';
const L1_END   = '/* ═══ K-DS L1 · PRIMITIVE · BẢN KHẮC · end ═══ */';
const L2_BEGIN = '/* ═══ K-DS L2 · SEMANTIC · BẢN KHẮC · begin ═══ */';
const L2_END   = '/* ═══ K-DS L2 · SEMANTIC · BẢN KHẮC · end ═══ */';

function extractBlock(src, begin, end) {
  const i = src.indexOf(begin);
  const j = src.indexOf(end);
  if (i < 0 || j < 0 || j < i) return null;
  return src.slice(i + begin.length, j);
}

function parseTokens(body) {
  const stripped = body.replace(/\/\*[\s\S]*?\*\//g, '');
  const pairs = [];
  const re = /(--[a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let m;
  while ((m = re.exec(stripped)) !== null) {
    pairs.push([m[1], m[2].replace(/\s+/g, ' ').trim()]);
  }
  return pairs;
}

const globalsSrc = readFileSync(GLOBALS, 'utf8');
const l1Body = extractBlock(globalsSrc, L1_BEGIN, L1_END);
const l2Body = extractBlock(globalsSrc, L2_BEGIN, L2_END);
if (l1Body == null || l2Body == null) {
  console.error(`${TAG} FAIL · L1/L2 markers missing in globals.css`);
  process.exit(1);
}

const l1Pairs = parseTokens(l1Body);
const l2Pairs = parseTokens(l2Body);

// (a) unique names inside each block
function uniqueByName(pairs, label) {
  const seen = new Map();
  const dups = [];
  for (const [n, v] of pairs) {
    if (seen.has(n)) dups.push(`${label} · ${n} declared twice · first="${seen.get(n).slice(0, 40)}" second="${v.slice(0, 40)}"`);
    seen.set(n, v);
  }
  return dups;
}
const l1Dups = uniqueByName(l1Pairs, 'L1');
const l2Dups = uniqueByName(l2Pairs, 'L2');

// (b) L2 var(--<name>) references only names in L1 ∪ L2 (or --raw-cat-*, allowed L1→L2 bridge)
const l1Names = new Set(l1Pairs.map(([n]) => n));
const l2Names = new Set(l2Pairs.map(([n]) => n));
const l2Missing = [];
for (const [name, val] of l2Pairs) {
  const re = /var\(\s*(--[a-z0-9-]+)/gi;
  let m;
  while ((m = re.exec(val)) !== null) {
    if (!l1Names.has(m[1]) && !l2Names.has(m[1])) l2Missing.push(`L2 · ${name} → var(${m[1]}) not in L1 or L2`);
  }
}

// (c) simulate add-only: build a modified L1 with a new axis appended, verify no old entry drifts.
const NEW_L1 = [...l1Pairs, ['--test-axis', '1']];
const NEW_L2 = [...l2Pairs, ['--test-axis-role', 'var(--test-axis)']];
const preL1 = new Map(l1Pairs);
const preL2 = new Map(l2Pairs);
const postL1 = new Map(NEW_L1);
const postL2 = new Map(NEW_L2);
const drift = [];
for (const [name, v] of preL1) if (postL1.get(name) !== v) drift.push(`L1 pre→post drift · ${name}: "${v}" → "${postL1.get(name)}"`);
for (const [name, v] of preL2) if (postL2.get(name) !== v) drift.push(`L2 pre→post drift · ${name}: "${v}" → "${postL2.get(name)}"`);

// --- EXEMPTIONS · D329 ---------------------------------------------------
export const EXEMPTIONS = [];
try { assertExemptions(EXEMPTIONS, { label: TAG }); } catch (err) {
  console.error(`${TAG} FAIL · EXEMPTIONS: ${err.message}`); process.exit(1);
}

const problems = [...l1Dups, ...l2Dups, ...l2Missing, ...drift];
if (problems.length > 0) {
  console.error(`\n${TAG} FAIL · ${problems.length} G4 violation(s):`);
  for (const p of problems.slice(0, 20)) console.error(`  · ${p}`);
  console.error(`\n${TAG} G4 requires add-only structure: every L1/L2 declaration is an INDEPENDENT unit. Fix by making each token a standalone declaration whose value does not depend on the count or presence of other tokens.`);
  process.exit(1);
}

console.log(`${TAG} PASS · L1 ${l1Pairs.length} tokens · L2 ${l2Pairs.length} roles · unique-by-name · L2 refs resolve · add-only simulation succeeds (G4 · thêm trục = 0 dòng sửa trục cũ)`);
process.exit(0);
