// kt-app-identity-header (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FILE = join(__dirname, '..', 'src', 'components', 'master-data-detail', 'IdentityHeader.tsx');
const src = readFileSync(FILE, 'utf8');

test('identity · exports IdentityHeader + Avatar', () => {
  assert.match(src, /export function IdentityHeader/);
  assert.match(src, /export function Avatar/);
});

test('identity · IdentityHeader emits .${variant}-hero root', () => {
  assert.ok(src.includes('`${variant}-hero`'));
});

test('identity · hero-main + hero-row-1 sub-atoms', () => {
  assert.ok(src.includes('`${variant}-hero-main`'));
  assert.ok(src.includes('`${variant}-hero-row-1`'));
});

test('identity · code-badge renders code prop', () => {
  assert.ok(src.includes('`${variant}-code-badge`'));
});

test('identity · header-actions column at right', () => {
  assert.ok(src.includes('`${variant}-header-actions`'));
});

test('identity · title accepts string OR ReactNode (renders h1 when string)', () => {
  assert.match(src, /typeof title === ['"]string['"]/);
  assert.ok(src.includes('`${variant}-hero-name`'));
});

test('identity · optional slots: handoverPill · kpiStrip · statusPill · kindTag', () => {
  assert.match(src, /handoverPill\??:/);
  assert.match(src, /kpiStrip\??:/);
  assert.match(src, /statusPill\??:/);
  assert.match(src, /kindTag\??:/);
});

test('identity · Avatar emits .${variant}-avatar[data-hue=<hue>]', () => {
  assert.ok(src.includes('`${variant}-avatar`'));
  assert.match(src, /data-hue=\{hue\}/);
});

test('identity · Avatar hue prop typed AvatarHue (6 hues)', () => {
  assert.match(src, /hue:\s*AvatarHue/);
});
