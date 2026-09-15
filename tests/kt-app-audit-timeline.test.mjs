// kt-app-audit-timeline (K-AFFPROFILE-PAGES-V2 · kỳ 3 · α · 2026-09-15)
// Master 5 Path A phán 15/09 · AuditTimeline is NEW kỳ 3 mint (NOT extracted
// from kỳ 2 HistoryTab · that stays as 7-col table renderer per D398 §History).
// This test verifies the 6-atom shape R-COMP-04(1) uniform across variants.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FILE = join(__dirname, '..', 'src', 'components', 'audit', 'AuditTimeline.tsx');
const src = readFileSync(FILE, 'utf8');

test('audit-timeline · 6-atom shape emitted (R-COMP-04(1))', () => {
  for (const atom of ['preview', 'row', 'dot', 'body', 'actor', 'time']) {
    assert.ok(src.includes(`\`\${variant}-audit-${atom}\``), `atom \`\${variant}-audit-${atom}\` missing`);
  }
});

test('audit-timeline · consumes classifyAuditRow from offer-history.mjs', () => {
  assert.match(
    src,
    /import\s*\{\s*classifyAuditRow\s*\}\s*from\s*['"]@\/lib\/audit\/offer-history\.mjs['"]/,
  );
});

test('audit-timeline · uses passwordMasked flag (Q-84-08 · D104)', () => {
  assert.match(src, /passwordMasked/);
  assert.match(src, /['"]•••['"]/);
});

test('audit-timeline · empty-state fallback rendered', () => {
  assert.match(src, /rows\.length === 0/);
  assert.match(src, /emptyStateLabel/);
});

test('audit-timeline · truc chip rendered INSIDE audit-body (not separate atom)', () => {
  // Master 5 R-COMP-04(1): truc-column semantics fold into audit-body
  const bodyIdx = src.indexOf('${variant}-audit-body');
  const trucIdx = src.indexOf('c.trucLabel');
  assert.ok(bodyIdx > 0 && trucIdx > bodyIdx, 'trucLabel must render after audit-body opener');
});

test('audit-timeline · NO .aac-audit-line / .aac-audit-truc class emission (canvas 2 dropped)', () => {
  // Assert against className= attribute or template-literal emission ·
  // comments referencing these names ("no aac-audit-line" prose) are allowed.
  assert.doesNotMatch(src, /className=[`'"]{1}[^`'"]*aac-audit-line/, 'className must not contain aac-audit-line');
  assert.doesNotMatch(src, /className=[`'"]{1}[^`'"]*aac-audit-truc/, 'className must not contain aac-audit-truc');
});

test('audit-timeline · variant prop typed Variant (all 3 accepted)', () => {
  assert.match(src, /variant:\s*Variant/);
});
