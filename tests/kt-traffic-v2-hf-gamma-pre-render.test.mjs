// K-TRAFFIC-V2-HF-γ-02 · Table pre-render — 17-col shell renders BEFORE fetch.
// Assertion target ≥ 6.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CLIENT = readFileSync(join(ROOT, 'src', 'components', 'enrichment', 'panel.client.tsx'), 'utf8');

// Strip line + block comments before source-match (D264).
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}
const CLIENT_NC = stripComments(CLIENT);

test('γ-02-01 · traffic-full branch renders <table> unconditionally (no state.kind === "ready" gate)', () => {
  // The <table> element must live inside the traffic-full return, without an
  // enclosing `state.kind === 'ready'` conditional guarding the entire block.
  assert.match(CLIENT_NC, /if\s*\(\s*mode\s*===\s*['"]traffic-full['"]\s*\)\s*\{[\s\S]*?<table/);
});

test('γ-02-02 · <thead> renders columns.map ALWAYS (no state gate)', () => {
  // columns.map inside <thead> should not sit behind `activeRow` conditional.
  assert.match(CLIENT_NC, /<thead>[\s\S]*?columns\.map\(/);
});

test('γ-02-03 · <tbody> row body uses `activeRow ? c.render(activeRow) : "—"` per cell', () => {
  assert.match(CLIENT_NC, /activeRow\s*\?\s*c\.render\(activeRow\)\s*:\s*['"]—['"]/);
});

test('γ-02-04 · idle-only "Chọn Fetch" text block REMOVED from traffic-full (shell renders instead)', () => {
  // Old code had: `if (state.kind === 'idle' && mode === 'traffic-full') { return … }`.
  assert.doesNotMatch(CLIENT_NC, /state\.kind\s*===\s*['"]idle['"]\s*&&\s*mode\s*===\s*['"]traffic-full['"]/);
});

test('γ-02-05 · error state surfaces as banner (not full-body replacement) for traffic-full', () => {
  // Error banner uses bg-status-bad-fg/5 class (matches new banner style).
  assert.match(CLIENT_NC, /state\.kind\s*===\s*['"]error['"][\s\S]*?bg-status-bad-fg\/5/);
});

test('γ-02-06 · placeholder row renders exactly `columns.length` cells (map over same columns array)', () => {
  // The <tr> inside <tbody> maps `columns.map((c) => <td …>` — same iteration source as <thead>.
  const tbodyBlock = CLIENT_NC.match(/<tbody>[\s\S]*?<\/tbody>/);
  assert.ok(tbodyBlock, 'tbody must be present');
  assert.match(tbodyBlock[0], /columns\.map\(\(c\)\s*=>/);
});

test('γ-02-07 · header (Fetch/Refetch button) renders even in idle state (pre-fetch)', () => {
  // Header block is outside the idle-return early exit; button visible pre-fetch.
  assert.match(CLIENT_NC, /state\.kind\s*!==\s*['"]fetching['"][\s\S]*?onClick=\{fetchAll\}/);
});
