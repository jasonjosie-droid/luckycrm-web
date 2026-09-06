// K-ADS-SCANNER-HF-α · CP-5 · A1 textarea fixed + A2 3-col grid Q1(d) + A3 Scan Console always visible.
//
// Grep-based per Ⓜ3 (LKCRM has no RTL DOM-render infra). Layout invariants are
// verified via source anchors, not by mounting the tree.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SCAN_FORM = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'ScanForm.tsx');
const SCAN_CONSOLE = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'ScanConsolePanel.tsx');
const CLIENT = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', 'AdsScannerClient.tsx');

const scanForm = readFileSync(SCAN_FORM, 'utf8');
const scanConsole = readFileSync(SCAN_CONSOLE, 'utf8');
const client = readFileSync(CLIENT, 'utf8');

// ─── A1 · Textarea fixed height + internal scroll ────────────────────────

test('A1 · textarea uses rows={10} (fixed height per spec §5.1)', () => {
  assert.match(scanForm, /<textarea\b[\s\S]{0,300}rows=\{10\}/, 'textarea rows={10}');
});

test('A1 · textarea prevents manual resize + scrolls internally on overflow', () => {
  assert.match(scanForm, /<textarea\b[\s\S]{0,400}className="[^"]*\bresize-none\b/, 'resize-none in className');
  assert.match(scanForm, /<textarea\b[\s\S]{0,400}className="[^"]*\boverflow-y-auto\b/, 'overflow-y-auto in className');
});

test('A1 · font-mono retained from CP-2 (regression guard)', () => {
  assert.match(scanForm, /<textarea\b[\s\S]{0,400}className="[^"]*\bfont-mono\b/, 'font-mono preserved');
});

// ─── A2 · 3-col equal grid (Q1(d)) ───────────────────────────────────────

test('A2 · uses `grid-cols-1 md:grid-cols-3` (mobile stacks, ≥md 3 equal cols)', () => {
  assert.match(scanForm, /className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch"/, 'canonical grid class chain');
});

test('A2 · Col 1 = textarea, Col 2 = mode-conditional picker, Col 3 = control cluster (structural anchors)', () => {
  // Textarea appears first — Col 1.
  const idxTextarea = scanForm.indexOf('<textarea');
  // Picker ternary lives between Col 1 and Col 3.
  const idxPickerTernary = scanForm.search(/isDomain\s*[\r\n\s]*\?\s*<OfferPicker\b/);
  // Col 3 is the control cluster wrapper (flex-column · gap).
  const idxCol3 = scanForm.search(/\{\/\*\s*Col 3\s*·\s*control cluster/);
  assert.ok(idxTextarea > -1 && idxPickerTernary > -1 && idxCol3 > -1, 'each column landmark present');
  assert.ok(idxTextarea < idxPickerTernary, 'textarea before picker');
  assert.ok(idxPickerTernary < idxCol3, 'picker before Col 3');
});

test('A2 · Col 3 sub-sections divided by role="separator" — at least 3 dividers', () => {
  // Uses <div role="separator" className="border-t border-decorative" /> in place
  // of <hr> to comply with G-29 component-anatomy guard (DR-14..DR-18 flags <hr>).
  const dividers = scanForm.match(/<div role="separator" className="border-t border-decorative"\s*\/?>/g) || [];
  assert.ok(dividers.length >= 3, `expected ≥3 role=separator dividers, got ${dividers.length}`);
});

test('A2 · SCAN button is full-width in its sub-section (flex:1)', () => {
  assert.match(scanForm, /style=\{\{\s*\.\.\.btnPrimary,\s*flex:\s*1\s*\}\}[^>]*>SCAN</, 'SCAN button flex:1 anchoring');
});

test('A2 · STOP button still rendered inside scanning branch, alongside SCAN', () => {
  // STOP button lives inside a `{p.scanning && (...)}` conditional near SCAN.
  assert.match(scanForm, /\{p\.scanning\s*&&\s*\([\s\S]{0,300}<Icon name="stop"[\s\S]{0,60}STOP/, 'STOP inside scanning branch');
});

test('A2 · mode=advertiser retains "Advertiser scan luôn lấy toàn bộ." muted note', () => {
  assert.match(scanForm, /Advertiser scan luôn lấy toàn bộ\./, 'advertiser-mode muted note preserved');
});

// ─── A3 · Scan Console always visible ────────────────────────────────────

test('A3 · AdsScannerClient renders <ScanConsolePanel> unconditionally (no `scanning || batchProgress.total` gate)', () => {
  // Anchor: raw invocation without a wrapping boolean guard on the same line.
  assert.match(client, /<ScanConsolePanel batchProgress=\{batchProgress\} logs=\{logs\} \/>/, 'unconditional render');
  // Anti-anchor: the old conditional wrapper must be gone.
  assert.doesNotMatch(
    client,
    /\{\(scanning\s*\|\|\s*batchProgress\.total\s*>\s*0\)\s*&&\s*\(\s*<ScanConsolePanel/,
    'old scanning-|| guard must be removed',
  );
});

test('A3 · ScanConsolePanel shows the idle empty-state hint when batchProgress.total===0 && logs.length===0', () => {
  assert.match(scanConsole, /const isIdle\s*=\s*batchProgress\.total\s*===\s*0\s*&&\s*logs\.length\s*===\s*0/, 'isIdle derivation');
  assert.match(scanConsole, /Bấm SCAN để bắt đầu quét\./, 'idle hint literal');
  // LogConsole rendered only in the non-idle branch.
  assert.match(scanConsole, /\{isIdle[\s\S]{0,220}<LogConsole logs=\{logs\}\s*\/>\s*\}/, 'ternary picks LogConsole when !isIdle');
});
