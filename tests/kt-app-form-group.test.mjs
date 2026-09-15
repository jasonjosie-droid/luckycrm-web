// kt-app-form-group (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)
// Two-part guard:
//   TIER A · shared FormGroup component emission (5-atom R-COMP-04(2))
//   TIER B · kỳ 2 ProfileForm consumer refactor · behaviour-preserved (variant='aod'
//     emits BEM class names matching kỳ 2 inline helper at ex-line 645)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const FG = readFileSync(join(ROOT, 'src', 'components', 'master-data-detail', 'FormGroup.tsx'), 'utf8');
const PF = readFileSync(join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'ProfileForm.tsx'), 'utf8');

// ══════════════════════════ TIER A ══════════════════════════

test('form-group · emits .${variant}-form-group root', () => {
  assert.ok(FG.includes('${variant}-form-group'));
});

test('form-group · .${variant}-form-group--boxed when boxed=true', () => {
  assert.ok(FG.includes('${variant}-form-group--boxed'));
});

test('form-group · 5-atom shape emitted (R-COMP-04(2))', () => {
  for (const atom of ['grid', 'group-head', 'group-title', 'group-line']) {
    assert.ok(FG.includes(`\${variant}-form-${atom}`), `atom -form-${atom} missing`);
  }
});

test('form-group · variant=aod emits kỳ 2 BEM naming (behaviour preservation)', () => {
  assert.match(FG, /['"]aod-form-group__head['"]/);
  assert.match(FG, /['"]aod-section-title['"]/);
  assert.match(FG, /['"]aod-form-group__line['"]/);
});

test('form-group · headerExtra slot preserved (γ-P3 pattern)', () => {
  assert.match(FG, /headerExtra\??:/);
  assert.match(FG, /\{headerExtra\}/);
});

test('form-group · animation delay via CSS custom property', () => {
  assert.match(FG, /animationDelay/);
});

// ══════════════════════════ TIER B · ProfileForm consumer ══════════════════════════

test('form-group · ProfileForm imports FormGroup from shared barrel', () => {
  assert.match(PF, /import\s*\{\s*FormGroup\s*\}\s*from\s*['"]@\/components\/master-data-detail['"]/);
});

test('form-group · ProfileForm has NO inline function FormGroup (deleted post-extraction)', () => {
  assert.doesNotMatch(PF, /^function FormGroup\(/m);
});

test('form-group · all 4 kỳ 2 call sites pass variant="aod"', () => {
  const calls = PF.match(/<FormGroup[\s\n]/g) ?? [];
  const withVariant = PF.match(/<FormGroup[\s\S]*?variant="aod"/g) ?? [];
  assert.equal(calls.length, 4, 'kỳ 2 ProfileForm must have exactly 4 FormGroup call sites');
  assert.equal(withVariant.length, 4, 'all 4 call sites must pass variant="aod"');
});
