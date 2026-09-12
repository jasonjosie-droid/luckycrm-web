// K-TRAFFIC-V2-INTAKE-α · OfferPicker DI DỜI D396 verification.
// AMENDMENT_α §OVERRIDE-B + §OVERRIDE-F:
//   - NEW location present, OLD location absent.
//   - ScanForm.tsx + IntakePanel.tsx import from nhà chung.
//   - _components/index.ts has 0 exports of OfferPicker (drop unconditional).
//   - Public API shape unchanged (export function OfferPicker + OfferPickerProps + onAppend).

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const NEW_PATH = join(ROOT, 'src', 'components', 'pickers', 'OfferPicker.tsx');
const OLD_PATH = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'OfferPicker.tsx');
const SCAN_FORM = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'ScanForm.tsx');
const INTAKE = join(ROOT, 'src', 'app', '(dash)', 'traffic-analysis', '_components', 'IntakePanel.tsx');
const BARREL = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', '_components', 'index.ts');

test('PDD-01 · new location src/components/pickers/OfferPicker.tsx EXISTS', () => {
  assert.ok(existsSync(NEW_PATH), `expected ${NEW_PATH} to exist post-D396 move`);
});

test('PDD-02 · old location src/app/(dash)/ads-scanner/_components/OfferPicker.tsx ABSENT', () => {
  assert.ok(!existsSync(OLD_PATH), `expected ${OLD_PATH} deleted post-D396 move`);
});

test('PDD-03 · public API shape preserved on the moved file (onAppend + OfferPickerProps + export function)', () => {
  const src = readFileSync(NEW_PATH, 'utf8');
  assert.match(src, /export\s+function\s+OfferPicker\b/);
  assert.match(src, /export\s+type\s+OfferPickerProps\s*=/);
  assert.match(src, /onAppend:\s*\(lines:\s*string\[\]\)\s*=>\s*void/);
});

test('PDD-04 · moved file carries D396 provenance banner (§OVERRIDE-F pin)', () => {
  const src = readFileSync(NEW_PATH, 'utf8');
  assert.match(src, /K-TRAFFIC-V2-INTAKE-α/);
  assert.match(src, /D396/);
});

test('PDD-05 · moved file preserves "use client" directive (D275 client-cửa)', () => {
  const src = readFileSync(NEW_PATH, 'utf8');
  assert.match(src, /^['"]use client['"];/m);
});

test('PDD-06 · ScanForm.tsx imports OfferPicker from nhà chung', () => {
  const src = readFileSync(SCAN_FORM, 'utf8');
  assert.match(src, /import\s*\{\s*OfferPicker\s*\}\s*from\s*['"]@\/components\/pickers\/OfferPicker['"]/);
  assert.doesNotMatch(src, /from\s*['"]\.\/OfferPicker['"]/);
});

test('PDD-07 · IntakePanel.tsx imports OfferPicker from nhà chung', () => {
  const src = readFileSync(INTAKE, 'utf8');
  assert.match(src, /import\s*\{\s*OfferPicker\s*\}\s*from\s*['"]@\/components\/pickers\/OfferPicker['"]/);
});

test('PDD-08 · ads-scanner barrel has 0 exports of OfferPicker post-α', () => {
  const src = readFileSync(BARREL, 'utf8');
  assert.doesNotMatch(src, /export\s*\{\s*OfferPicker\b/);
  assert.doesNotMatch(src, /export\s*\*\s*from\s*['"]\.\/OfferPicker['"]/);
});
