// K-ADS-SCANNER-HF-α · CP-8 · reusability grep for OUTBOUND artifacts.
//
// PLAN §3.5 KẾ THỪA 2-CHIỀU · OUTBOUND path guard:
//   O1 · <InlineToast> Provider + useInlineToast hook at src/components/toast/
//   O2 · <CopyBtn value> at src/components/copy/
// If either file gets moved without updating its consumers, this test goes
// red before ship. Top-level flat naming per Ⓜ1 (runner is non-recursive).

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const TOAST = join(ROOT, 'src', 'components', 'toast', 'InlineToast.tsx');
const COPY = join(ROOT, 'src', 'components', 'copy', 'CopyBtn.tsx');

test('O1 · src/components/toast/InlineToast.tsx exists at the shared path', () => {
  assert.ok(existsSync(TOAST), `${TOAST} missing — OUTBOUND path broken`);
});

test('O2 · src/components/copy/CopyBtn.tsx exists at the shared path', () => {
  assert.ok(existsSync(COPY), `${COPY} missing — OUTBOUND path broken`);
});

test('O1 · InlineToast exports the Provider + hook pair required by consumers', () => {
  const src = readFileSync(TOAST, 'utf8');
  assert.match(src, /export function InlineToastProvider/, 'InlineToastProvider export');
  assert.match(src, /export function useInlineToast/, 'useInlineToast export');
  assert.match(src, /export type ToastType/, 'ToastType export');
});

test('O2 · CopyBtn exports the named component consumers import', () => {
  const src = readFileSync(COPY, 'utf8');
  assert.match(src, /export function CopyBtn/, 'CopyBtn export');
});

test('O1 + O2 · consumer contract intact — CopyBtn imports useInlineToast from the shared toast path', () => {
  const src = readFileSync(COPY, 'utf8');
  assert.match(
    src,
    /import\s*\{\s*useInlineToast\s*\}\s*from\s*'@\/components\/toast\/InlineToast'/,
    'CopyBtn must import useInlineToast from the canonical @/components/toast/InlineToast path',
  );
});
