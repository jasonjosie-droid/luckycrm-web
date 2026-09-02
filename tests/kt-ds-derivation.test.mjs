#!/usr/bin/env node
// kt-ds-derivation · M6 · K-DS-GUARD (KHUNG) · DRV-01..06
//
// SOURCE: K-DS_PLAN §2.2 M6 (SỔ DẪN XUẤT CƯỠNG CHẾ) · D339 (ledger is enforced
// debt list) · §DS-R R16 (worker does not self-drop rows) · MASTER guidance:
// DRV-05 reads §9.1 row-sum by GREP from K-DS_PLAN.md — never hardcoded 62 so
// a future §9.1e is picked up without editing this test.
//
// The ledger `plans/20260829-lkcrm-v2/_survey/ds-derivation.ndjson` holds 62+
// rows, one per debt owed to bảy nguồn ngoài. Each row: PENDING / LANDED /
// DROPPED. This test is the mechanism that stops "món nợ biến mất lặng lẽ".
//
// Six assertions (§2.2 M6):
//   DRV-01  LANDED row → has `landed_in` (sha) AND `evidence` (resolvable file:line)
//   DRV-02  LANDED row → has a live test file matching its `guard` column
//   DRV-03  DROPPED row → has `note` explaining WHY + a D-id reference
//   DRV-04  Row count MAY NOT decrease vs baseline (a row disappearing lặng lẽ IS the drift)
//   DRV-05  Row count in NDJSON == sum of §9.1a+b+c+d table rows in K-DS_PLAN.md
//   DRV-06  Chain is NOT closed while any row is PENDING (informational at this stage)
//
// Baseline file: tests/__baselines__/kt-ds-derivation-count.txt (single integer).
// If count > baseline and env UPDATE_KT_DS_BASELINE=1 → baseline is rewritten.
// If count < baseline → HARD FAIL (drift caught).
// If count > baseline WITHOUT the env → SOFT FAIL asking for explicit bump.

import { readFileSync, existsSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertExemptions } from './_lib/exemptions.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = join(__dirname, '..');                              // lucky-crm-w2/
const WORKSPACE_ROOT = join(REPO_ROOT, '..');                          // K:\...\LuckyCRM and LuckyPlayer\
const DOC_ROOT = join(WORKSPACE_ROOT, 'plans', '20260829-lkcrm-v2');
const NDJSON_PATH = join(DOC_ROOT, '_survey', 'ds-derivation.ndjson');
const PLAN_PATH   = join(DOC_ROOT, 'K-DS_PLAN.md');
const BASELINE_PATH = join(__dirname, '__baselines__', 'kt-ds-derivation-count.txt');

const TAG = '[kt-ds-derivation · M6]';
const failures = [];   // collect all assertion failures then exit non-zero at end
const warnings = [];

// ── LOAD (with graceful skip when doc repo not colocated · CI compat) ──────
// Doc repo is LOCAL-ONLY per D270 · GitHub Actions cloud runners clone the code
// repo standalone and will NEVER see plans/. M6 accountability is architecturally
// a doc-repo concern; the worker + MASTER both run this test locally where the
// doc repo IS colocated, so the DRV-01..06 assertion still gates every ship.
// On CI (or any environment without doc repo colocation) the test SKIPs
// gracefully with a WARN so the code-repo test suite stays GREEN and the
// remaining KHUNG guards (which scan src/ only) still run.
// Two states only: WARN-SKIP (missing doc) or PASS (full assertion).
const docNdjson = existsSync(NDJSON_PATH);
const docPlan = existsSync(PLAN_PATH);
if (!docNdjson || !docPlan) {
  console.warn(
    `${TAG} SKIPPED · doc repo not colocated (CI environment) · full DRV-01..06 `
    + `assertion runs only when doc repo present alongside code repo`,
  );
  console.warn(`${TAG} details: NDJSON=${docNdjson ? 'present' : 'MISSING'} at ${NDJSON_PATH}`);
  console.warn(`${TAG} details: PLAN=${docPlan ? 'present' : 'MISSING'} at ${PLAN_PATH}`);
  process.exit(0);
}

const ndjsonRaw = readFileSync(NDJSON_PATH, 'utf8');
const rows = [];
{
  const lines = ndjsonRaw.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch (err) {
      failures.push(`ndjson line ${i + 1} is not valid JSON: ${err.message}`);
      continue;
    }
    if (typeof row !== 'object' || row === null) {
      failures.push(`ndjson line ${i + 1} is not an object`);
      continue;
    }
    for (const field of ['id', 'tier', 'clause', 'guard', 'status']) {
      if (!(field in row)) {
        failures.push(`ndjson line ${i + 1} (id=${row.id || '?'}) missing field ${field}`);
      }
    }
    rows.push({ ...row, _lineNumber: i + 1 });
  }
}

const planRaw = readFileSync(PLAN_PATH, 'utf8');

// ── DRV-01 ──────────────────────────────────────────────────────────────────
// LANDED rows have landed_in (non-empty string, plausible sha) AND evidence
// (file:line format where file is resolvable relative to WORKSPACE_ROOT or REPO_ROOT).
const landedRows = rows.filter((r) => r.status === 'LANDED');
for (const r of landedRows) {
  if (!r.landed_in || typeof r.landed_in !== 'string' || r.landed_in.length < 7) {
    failures.push(`DRV-01 · ${r.id} · status=LANDED but landed_in="${r.landed_in}" (needs a sha ≥ 7 chars)`);
  }
  if (!r.evidence || typeof r.evidence !== 'string') {
    failures.push(`DRV-01 · ${r.id} · status=LANDED but evidence="${r.evidence}" (needs file:line)`);
    continue;
  }
  // evidence format: <path>:<line> where line is an integer OR just <path> for whole-file evidence
  // Prefer file:line. Accept file alone if the guard is a filename-existence proof (e.g. harness bootstrap).
  const m = r.evidence.match(/^([^:]+):(\d+)(?::(\d+))?$/) || r.evidence.match(/^([^:]+)$/);
  if (!m) {
    failures.push(`DRV-01 · ${r.id} · evidence "${r.evidence}" does not match <path>:<line> or <path>`);
    continue;
  }
  const relPath = m[1];
  const line = m[2] ? Number(m[2]) : null;
  const abs1 = resolve(WORKSPACE_ROOT, relPath);
  const abs2 = resolve(REPO_ROOT, relPath);
  const abs = existsSync(abs1) ? abs1 : (existsSync(abs2) ? abs2 : null);
  if (!abs) {
    failures.push(`DRV-01 · ${r.id} · evidence path "${relPath}" not resolvable from workspace or repo root`);
    continue;
  }
  if (line !== null) {
    try {
      const src = readFileSync(abs, 'utf8');
      const nLines = src.split('\n').length;
      if (line < 1 || line > nLines) {
        failures.push(`DRV-01 · ${r.id} · evidence line ${line} out of range (${abs} has ${nLines} lines)`);
      }
    } catch (err) {
      failures.push(`DRV-01 · ${r.id} · could not read evidence file ${abs}: ${err.message}`);
    }
  }
}

// ── DRV-02 ──────────────────────────────────────────────────────────────────
// Every LANDED row's guard maps to a live test file. Mapping convention:
//   G-XX (e.g. G-25, G-27, G-19b, G-24c)  → tests/kt-ds-g<xx>*.test.mjs (case-insensitive)
//   G-R* (aggregate marker for DR-23)      → tests/kt-ds-render*.mjs   (Playwright harness)
//   G-Rn (n∈1..5)                          → tests/kt-ds-render*.mjs   (same harness)
//   R8, R15 (meta)                         → tests/kt-ds-r<n>*.test.mjs
// If future guards land, extend GUARD_TO_TEST_PATTERN below.
//
// GUARD_ALIAS · NGƯỠNG LÔ 0 vòng 2 · 0.c β (MASTER phán ca 9 · 03/09 · Q5-A):
// Some guards live in a sister test file whose basename does NOT match the
// `kt-ds-<slug>*` convention. Consult this alias BEFORE the naming convention
// and resolve via existsSync (never widen TEST_FILES beyond `kt-ds-*`, per
// MASTER's Q5-A ruling — that would leak non-K-DS names into the naming
// branch). L-02: no second scanner is created; the aliased test remains the
// single canonical scanner for its guard.
import { readdirSync } from 'node:fs';
const TESTS_DIR = __dirname;
const TEST_FILES = readdirSync(TESTS_DIR).filter((f) => f.startsWith('kt-ds-') && f.endsWith('.mjs'));
const GUARD_ALIAS = Object.freeze({
  'G-02': 'kt-ui-law.test.mjs', // G-02 (shadow · S-12) canonical scanner lives in kt-ui-law
});
function guardToTestFile(guard) {
  const upper = String(guard).toUpperCase();
  const aliased = GUARD_ALIAS[upper];
  if (aliased) {
    return existsSync(join(TESTS_DIR, aliased)) ? aliased : null;
  }
  const g = String(guard).toLowerCase();
  if (g === 'g-r*' || /^g-r\d$/.test(g)) {
    return TEST_FILES.find((f) => /^kt-ds-render/.test(f)) || null;
  }
  // G-XX or R-X → strip prefix, match kt-ds-<slug>*
  const slug = g.replace(/^g-/, 'g').replace(/^r/, 'r'); // g25 / g19b / r8 / r15
  return TEST_FILES.find((f) => f.startsWith(`kt-ds-${slug}-`) || f.startsWith(`kt-ds-${slug}.`)) || null;
}
for (const r of landedRows) {
  const tf = guardToTestFile(r.guard);
  if (!tf) {
    failures.push(`DRV-02 · ${r.id} · guard "${r.guard}" has no live test file matching kt-ds-<slug>*.mjs in tests/`);
  }
}

// ── DRV-03 ──────────────────────────────────────────────────────────────────
// DROPPED rows need note (non-empty) + a D-id reference (D\d+) inside the note or a `dropped_by` field.
const droppedRows = rows.filter((r) => r.status === 'DROPPED');
for (const r of droppedRows) {
  const note = String(r.note || '');
  if (!note.trim()) {
    failures.push(`DRV-03 · ${r.id} · status=DROPPED but note is empty (need reason)`);
  }
  const dRef = /(^|\W)D\d+(@\d{8})?(\W|$)/.test(note) || (r.dropped_by && /D\d+/.test(String(r.dropped_by)));
  if (!dRef) {
    failures.push(`DRV-03 · ${r.id} · status=DROPPED but no D-record reference (D\\d+) in note or dropped_by`);
  }
}

// ── DRV-04 ──────────────────────────────────────────────────────────────────
// Row count MAY NOT decrease vs baseline. A row disappearing silently IS the drift.
const currentCount = rows.length;
let baselineCount = null;
if (existsSync(BASELINE_PATH)) {
  const bl = readFileSync(BASELINE_PATH, 'utf8').trim().split('\n').filter((l) => !l.startsWith('#'))[0];
  baselineCount = Number(bl);
  if (!Number.isFinite(baselineCount)) {
    failures.push(`DRV-04 · baseline file ${BASELINE_PATH} not readable as integer`);
    baselineCount = null;
  }
}
if (baselineCount === null) {
  // Bootstrap: baseline missing. Write it with current count and warn.
  writeFileSync(
    BASELINE_PATH,
    `# baseline for kt-ds-derivation row count · M6 DRV-04\n`
    + `# generated ${new Date().toISOString()}\n`
    + `${currentCount}\n`,
  );
  warnings.push(`DRV-04 · baseline bootstrapped at ${currentCount} rows (file: tests/__baselines__/kt-ds-derivation-count.txt)`);
  baselineCount = currentCount;
}
if (currentCount < baselineCount) {
  failures.push(
    `DRV-04 · row count ${currentCount} < baseline ${baselineCount}. `
    + `A row disappeared. Restore it or, if a D-record explicitly authorises removal, `
    + `mark the row DROPPED with a D-id note (DRV-03) instead of deleting.`,
  );
} else if (currentCount > baselineCount) {
  if (process.env.UPDATE_KT_DS_BASELINE === '1') {
    writeFileSync(
      BASELINE_PATH,
      `# baseline for kt-ds-derivation row count · M6 DRV-04\n`
      + `# updated ${new Date().toISOString()} · was ${baselineCount} · now ${currentCount}\n`
      + `${currentCount}\n`,
    );
    warnings.push(`DRV-04 · baseline updated ${baselineCount} → ${currentCount} (UPDATE_KT_DS_BASELINE=1)`);
  } else {
    failures.push(
      `DRV-04 · row count ${currentCount} > baseline ${baselineCount}. `
      + `New rows added — set UPDATE_KT_DS_BASELINE=1 to bump the baseline explicitly.`,
    );
  }
}

// ── DRV-05 ──────────────────────────────────────────────────────────────────
// Sum of §9.1 (a subsections) table rows in K-DS_PLAN.md == ndjson row count.
// Grep-based, so future §9.1e is picked up without editing this test.
// Section markers: `### 9.1 · ...`, `### 9.1b · ...`, `### 9.1c · ...`, `### 9.1d · ...`, `### 9.1e · ...`
// End of last subsection: any line matching `### 9.\d` where the number is not 1.x (i.e. §9.2 / §9.3 / ...).
function countTableRowsInSubsections(planText) {
  const lines = planText.split('\n');
  let total = 0;
  let inSection = false;
  const perSection = {};
  let currentLabel = null;
  const RX_SECTION_START = /^### 9\.1([a-z]?)\s/;
  const RX_SECTION_OTHER = /^### 9\.([2-9])/;   // §9.2, §9.3, ... — end of §9.1x range
  const RX_TABLE_ROW    = /^\|\s+\d+\s+\|/;      // "| 42 |" — data row with integer id in first col
  for (const ln of lines) {
    const startM = ln.match(RX_SECTION_START);
    if (startM) {
      inSection = true;
      currentLabel = `9.1${startM[1] || ''}`;
      perSection[currentLabel] = 0;
      continue;
    }
    if (RX_SECTION_OTHER.test(ln)) {
      inSection = false;
      currentLabel = null;
      continue;
    }
    if (inSection && RX_TABLE_ROW.test(ln)) {
      total += 1;
      if (currentLabel) perSection[currentLabel] += 1;
    }
  }
  return { total, perSection };
}
const { total: planSum, perSection } = countTableRowsInSubsections(planRaw);
if (planSum !== currentCount) {
  failures.push(
    `DRV-05 · ndjson has ${currentCount} rows but K-DS_PLAN.md §9.1* tables sum to ${planSum}. `
    + `Per-subsection: ${JSON.stringify(perSection)}. `
    + `The two views MUST NOT drift apart (M6 · every learned clause has one row in each).`,
  );
}

// ── DRV-06 ──────────────────────────────────────────────────────────────────
// Chain NOT CLOSED while any row is PENDING. This is informational at the KHUNG
// stage — reported but not a failure. When PENDING == 0, the chain is closable.
const pendingCount = rows.filter((r) => r.status === 'PENDING').length;

// ── EXEMPTIONS (D329 · R8) ──────────────────────────────────────────────────
export const EXEMPTIONS = [];
try {
  assertExemptions(EXEMPTIONS, { label: TAG });
} catch (err) {
  failures.push(`EXEMPTIONS · ${err.message}`);
}

// ── REPORT ──────────────────────────────────────────────────────────────────
console.log(`${TAG} rows=${currentCount} LANDED=${landedRows.length} DROPPED=${droppedRows.length} PENDING=${pendingCount}`);
console.log(`${TAG} §9.1 table sum: ${JSON.stringify(perSection)} (total ${planSum})`);
for (const w of warnings) console.log(`${TAG} WARN · ${w}`);
if (failures.length === 0) {
  console.log(`${TAG} PASS · DRV-01..06 xanh`);
  if (pendingCount > 0) {
    console.log(`${TAG} note · chain NOT CLOSED (DRV-06): ${pendingCount} row PENDING`);
  }
  process.exit(0);
}
console.error(`\n${TAG} FAIL · ${failures.length} assertion failure${failures.length === 1 ? '' : 's'}:`);
for (const f of failures) console.error(`  · ${f}`);
process.exit(1);
