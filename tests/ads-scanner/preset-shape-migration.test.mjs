// K-ADS-SCANNER-UX-EXTRACT · CP-3 · M6 preset shape migration guard.
//
// Legacy presets may carry non-default Format/Giới hạn/Country (now hidden inside
// AdvancedDrawer). loadPreset() MUST warn the user before silently loading such a
// preset (CẤM silent-drop). Detected via `confirm(...)` prompt referencing the
// drifting field(s) in the message.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..', '..');
const CONTAINER = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', 'AdsScannerClient.tsx');

const src = readFileSync(CONTAINER, 'utf8');

test('preset-migration · loadPreset detects legacy Format drift (Format !== TEXT)', () => {
  // Container must guard against silent load when preset carries a non-default Format.
  assert.match(src, /c\.format\s*&&\s*c\.format\s*!==\s*'TEXT'/, 'loadPreset must detect Format ≠ TEXT drift');
});

test('preset-migration · loadPreset detects legacy Giới hạn drift (limit !== "0")', () => {
  assert.match(src, /c\.limit\s*&&\s*c\.limit\s*!==\s*'0'/, 'loadPreset must detect Giới hạn ≠ 0 drift');
});

test('preset-migration · loadPreset detects legacy Country drift', () => {
  assert.match(src, /c\.country/, 'loadPreset must inspect c.country for drift');
});

test('preset-migration · loadPreset calls confirm() before loading drifted preset (no silent drop)', () => {
  // Match loadPreset body containing confirm(...) call.
  const loadPresetMatch = src.match(/function\s+loadPreset\s*\([\s\S]*?\n\s{2}\}/);
  assert.ok(loadPresetMatch, 'loadPreset function body not extractable');
  assert.match(loadPresetMatch[0], /confirm\(/, 'loadPreset must invoke confirm() when drift detected');
});
