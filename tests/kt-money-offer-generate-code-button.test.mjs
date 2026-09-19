// K-MONEY-GRAIN β · 2026-09-20 · HF-Bug3 button source-truth guards
//
// Reads `src/app/(dash)/affiliate-offers/[id]/_components/ProfileForm.tsx` and
// `src/app/(dash)/affiliate-offers/[id]/_components/ProfileTab.tsx` and asserts:
//   • canGenerateOfferCode?: boolean prop widens ProfileFormProps (default false)
//   • ProfileTab passes canGenerateOfferCode={canManage} to ProfileForm
//   • HoSoDuAnCard receives offerId + canGenerateOfferCode + threads to the
//     Mã dự án FieldSkin row
//   • showGenButton predicate = form.projectCode == null && canGenerateOfferCode
//   • button renders inside <FieldSkin label="Mã dự án"> · disabled + aria-busy
//     during genPending · Path A optimistic setField('projectCode', data.code)
//   • fetch calls POST /api/affiliate-offers/{offerId}/generate-code with '{}'
//   • useInlineToast is imported and consumed for success + error surfaces
//   • error branches handle already-generated · landing-domain-empty · forbidden
//   • 'use client' directive preserved on line 1 (§NÂNG-LUẬT #17 HARD)
//
// Source-truth pattern per memory HARD `feedback_test_guard_reads_source` +
// `feedback_client_boundary_grep_verify_pre_push` · no DOM runtime.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const FORM = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'ProfileForm.tsx');
const TAB = join(ROOT, 'src', 'app', '(dash)', 'affiliate-offers', '[id]', '_components', 'ProfileTab.tsx');

// ═══════════════════════ (A) File existence ═══════════════════════

test('ProfileForm.tsx exists', () => {
  assert.equal(existsSync(FORM), true);
});

test('ProfileTab.tsx exists', () => {
  assert.equal(existsSync(TAB), true);
});

// ═══════════════════════ (B) Client boundary preserved (§NÂNG-LUẬT #17 HARD) ═══════════════════════

test('ProfileForm.tsx line 1 = \'use client\' (client boundary preserved · no new hop)', () => {
  const src = readFileSync(FORM, 'utf8');
  const firstLine = src.split('\n')[0].trim();
  assert.equal(firstLine, "'use client';");
});

// ═══════════════════════ (C) ProfileFormProps widens with canGenerateOfferCode ═══════════════════════

test('ProfileFormProps declares optional canGenerateOfferCode?: boolean', () => {
  const src = readFileSync(FORM, 'utf8');
  assert.match(src, /canGenerateOfferCode\?\s*:\s*boolean/);
});

test('ProfileForm destructures canGenerateOfferCode = false (default guard)', () => {
  const src = readFileSync(FORM, 'utf8');
  assert.match(src, /canGenerateOfferCode\s*=\s*false/);
});

// ═══════════════════════ (D) ProfileTab passes canGenerateOfferCode={canManage} ═══════════════════════

test('ProfileTab.tsx passes canGenerateOfferCode={canManage} to <ProfileForm>', () => {
  const src = readFileSync(TAB, 'utf8');
  assert.match(src, /canGenerateOfferCode\s*=\s*\{\s*canManage\s*\}/);
});

// ═══════════════════════ (E) HoSoDuAnCard thread ═══════════════════════

test('ProfileForm passes offerId + canGenerateOfferCode into HoSoDuAnCard', () => {
  const src = readFileSync(FORM, 'utf8');
  // The JSX call to <HoSoDuAnCard> must carry both props.
  assert.match(src, /<HoSoDuAnCard[\s\S]*?offerId=\{offerId\}[\s\S]*?canGenerateOfferCode=\{canGenerateOfferCode\}/);
});

test('HoSoDuAnCard signature accepts offerId: number + canGenerateOfferCode: boolean', () => {
  const src = readFileSync(FORM, 'utf8');
  assert.match(src, /function HoSoDuAnCard\(\{[\s\S]*?offerId,[\s\S]*?canGenerateOfferCode,/);
  assert.match(src, /offerId:\s*number;/);
  assert.match(src, /canGenerateOfferCode:\s*boolean;/);
});

// ═══════════════════════ (F) Visibility guard predicate ═══════════════════════

test('showGenButton = form.projectCode == null && canGenerateOfferCode (double protection)', () => {
  const src = readFileSync(FORM, 'utf8');
  assert.match(
    src,
    /showGenButton\s*=\s*form\.projectCode\s*==\s*null\s*&&\s*canGenerateOfferCode/,
    'both conditions must guard button visibility · projectCode wins even if role passes',
  );
});

// ═══════════════════════ (G) Button lives inside Mã dự án FieldSkin ═══════════════════════

test('button renders inside FieldSkin label="Mã dự án" · showGenButton gated', () => {
  const src = readFileSync(FORM, 'utf8');
  // The showGenButton conditional must appear in the same block as the "Mã dự án" label.
  assert.match(
    src,
    /label="Mã dự án"[\s\S]{0,400}\{showGenButton\s*&&\s*\(/,
    'button must be rendered inside the Mã dự án FieldSkin row',
  );
});

// ═══════════════════════ (H) Pending state + aria-busy ═══════════════════════

test('button disabled during genPending + aria-busy attribute wired', () => {
  const src = readFileSync(FORM, 'utf8');
  assert.match(src, /disabled=\{genPending\}/);
  assert.match(src, /aria-busy=\{genPending\}/);
});

// ═══════════════════════ (I) Fetch call shape ═══════════════════════

test('fetch POST /api/affiliate-offers/{offerId}/generate-code with body "{}"', () => {
  const src = readFileSync(FORM, 'utf8');
  assert.match(
    src,
    /fetch\(\s*`\/api\/affiliate-offers\/\$\{offerId\}\/generate-code`/,
  );
  assert.match(src, /method:\s*['"]POST['"]/);
});

// ═══════════════════════ (J) Path A optimistic setField ═══════════════════════

test('success branch: setField(\'projectCode\', String(data.code)) · optimistic UI (Path A)', () => {
  const src = readFileSync(FORM, 'utf8');
  assert.match(
    src,
    /setField\(\s*['"]projectCode['"]\s*,\s*String\(data\.code\)\s*\)/,
    'button vanishes optimistically via form.projectCode update',
  );
});

// ═══════════════════════ (K) InlineToast import + usage ═══════════════════════

test('useInlineToast imported from InlineToast provider module', () => {
  const src = readFileSync(FORM, 'utf8');
  assert.match(
    src,
    /import\s*\{[^}]*useInlineToast[^}]*\}\s*from\s*['"]@\/components\/toast\/InlineToast['"]/,
  );
});

test('toast.show fires on both success and error paths', () => {
  const src = readFileSync(FORM, 'utf8');
  const showCalls = src.match(/toast\.show\(/g) || [];
  assert.ok(showCalls.length >= 2, `expected ≥2 toast.show() calls · found ${showCalls.length}`);
});

// ═══════════════════════ (L) Error branches ═══════════════════════

test('error handler distinguishes already-generated · landing-domain-empty · forbidden', () => {
  const src = readFileSync(FORM, 'utf8');
  assert.match(src, /['"]already-generated['"]/);
  assert.match(src, /['"]landing-domain-empty['"]/);
  assert.match(src, /['"]forbidden['"]/);
});

// ═══════════════════════ (M) Widened hint ═══════════════════════

test('success toast surfaces widened + length when data.widened is true', () => {
  const src = readFileSync(FORM, 'utf8');
  assert.match(src, /data\.widened/);
  assert.match(src, /data\.length/);
});
