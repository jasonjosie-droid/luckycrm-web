// K-ADS-SCANNER-HF-α · CP-6 · B2 InlineToast wiring.
//
// Guards the ads-scanner client body against re-introducing native `alert()`
// and verifies the Provider/hook pair is wired around the component tree.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const CLIENT = join(ROOT, 'src', 'app', '(dash)', 'ads-scanner', 'AdsScannerClient.tsx');

const client = readFileSync(CLIENT, 'utf8');

test('B2 · 0 native `alert(` calls anywhere in AdsScannerClient (9 sites migrated)', () => {
  const hits = client.split('\n').flatMap((line, i) => (/\balert\(/.test(line) ? [i + 1] : []));
  assert.equal(hits.length, 0, `unexpected alert() sites at lines: ${hits.join(', ')}`);
});

test('B2 · imports InlineToastProvider + useInlineToast from @/components/toast/InlineToast', () => {
  assert.match(
    client,
    /import\s*\{\s*InlineToastProvider\s*,\s*useInlineToast\s*\}\s*from\s*'@\/components\/toast\/InlineToast'/,
    'named-import pair must exist',
  );
});

test('B2 · default export wraps <AdsScannerBody /> inside <InlineToastProvider>', () => {
  // Wrapper split so useInlineToast() can be called inside the body — a hook
  // call outside the Provider would throw per D364 fail-loud guard.
  assert.match(
    client,
    /export default function AdsScannerClient\(\)\s*\{[\s\S]{0,200}<InlineToastProvider>[\s\S]{0,80}<AdsScannerBody\s*\/>[\s\S]{0,80}<\/InlineToastProvider>/,
    'default export must wrap body in Provider',
  );
});

test('B2 · AdsScannerBody grabs `show` from useInlineToast at the top of its body', () => {
  assert.match(
    client,
    /function AdsScannerBody\(\)\s*\{[\s\S]{0,120}const\s*\{\s*show\s*\}\s*=\s*useInlineToast\(\)/,
    'AdsScannerBody must call useInlineToast() and destructure `show`',
  );
});

test('B2 · show() calls carry semantic type — warn for user-guidance, error for API failure, default ok for success', () => {
  // Guard: at least one warn (input-validation), at least one error (server-fail branch), and at least one plain ok (success).
  assert.match(client, /show\([^)]*,\s*'warn'\s*\)/, 'at least one warn-type show()');
  assert.match(client, /show\([^)]*,\s*'error'\s*\)/, 'at least one error-type show() for API failure');
  // Default (no type) — success show(). Anchor on one of the SpyHub success messages.
  assert.match(client, /show\(\s*`\$\{data\.created\.length\}\s+sang SpyHub/, 'success show() with default ok type');
});

test('B2 · SpyHub success/error paths split into if/else — no ternary alert-shape drift', () => {
  // Guard against a lazy refactor that resurrects the alert(ok ? … : …) shape.
  assert.doesNotMatch(client, /alert\(data\.ok\s*\?/, 'no alert(data.ok ? …) survivor');
  assert.match(client, /if\s*\(data\.ok\)\s*\{\s*show[\s\S]{0,300}else\s*\{\s*show\([^)]*,\s*'error'\s*\)/, 'if/else split on data.ok');
});
