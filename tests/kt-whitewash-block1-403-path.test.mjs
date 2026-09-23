// K-WHITEWASH · Block 1 · 403 render path (D465 prerequisite · D459 de-stealth).
//
// Source-truth guard (feedback_test_guard_reads_source). Two invariants:
//   (a) A reusable page-level 403 surface exists: src/components/errors/Forbidden.tsx
//       renders the canonical 403 UI, is a server component (no 'use client', so any
//       RSC page can `return <Forbidden/>`), and reuses the shared lock glyph.
//   (b) The API-side 403 is REUSED, not duplicated: src/lib/rbac-gate.ts still
//       returns a Response with status 403 (the uniform API 403 this page path twins).
//   (c) ÂM: the 403 path does NOT resurrect the deleted access-alert tripwire.
//
// ĐỎ→XANH: delete Forbidden.tsx ⇒ (a*) ĐỎ · change rbac-gate 403→404 ⇒ (b1) ĐỎ ·
// re-import recordProbe into Forbidden.tsx ⇒ (c1) ĐỎ.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'src');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ K-WHITEWASH · Block 1 · page-level 403 render path');

// ═══════════════════════════════════════════════════════════════════════════
// §a · Reusable page-level 403 surface
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ (a) src/components/errors/Forbidden.tsx · reusable 403 surface');

const FORBIDDEN_FILE = join(SRC, 'components', 'errors', 'Forbidden.tsx');
assert(existsSync(FORBIDDEN_FILE), '(a-0) Forbidden.tsx exists');
const forbiddenSrc = existsSync(FORBIDDEN_FILE) ? readFileSync(FORBIDDEN_FILE, 'utf8') : '';

// (a-1) exports a Forbidden component (named export any route can import).
assert(
  /export\s+function\s+Forbidden\b/.test(forbiddenSrc),
  '(a-1) exports `function Forbidden`',
);
// (a-2) renders the canonical 403 heading (default title carries "403").
assert(
  /403/.test(forbiddenSrc),
  '(a-2) renders the 403 heading',
);
// (a-3) uses the status-bad visual language (same tokens the inline 403 used).
assert(
  /border-status-bad-line/.test(forbiddenSrc)
  && /bg-status-bad-bg/.test(forbiddenSrc)
  && /text-status-bad-fg/.test(forbiddenSrc),
  '(a-3) uses status-bad tokens (border/bg/fg)',
);
// (a-4) reuses the shared lock glyph (no new icon dep).
assert(
  /import\s*\{[^}]*\bIcon\b[^}]*\}\s*from\s*['"]@\/components\/shell\/icons['"]/.test(forbiddenSrc)
  && /name=['"]lock['"]/.test(forbiddenSrc),
  '(a-4) imports shared Icon + renders lock glyph',
);
// (a-5) server component — NO 'use client' (so throwing-vs-returning gates in any
// RSC page can `return <Forbidden/>` directly · Block 3 uniform adoption).
assert(
  !/^\s*['"]use client['"]/m.test(forbiddenSrc),
  "(a-5) server component (no 'use client')",
);

// ═══════════════════════════════════════════════════════════════════════════
// §b · API-side 403 is REUSED, not duplicated
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ (b) src/lib/rbac-gate.ts · uniform API 403 reused');

const RBAC_FILE = join(SRC, 'lib', 'rbac-gate.ts');
const rbacSrc = readFileSync(RBAC_FILE, 'utf8');
assert(
  /status:\s*403/.test(rbacSrc),
  '(b-1) rbac-gate.ts returns a Response with status 403 (API 403 reused)',
);

// ═══════════════════════════════════════════════════════════════════════════
// §c · ÂM · the 403 path does not resurrect the tripwire
// ═══════════════════════════════════════════════════════════════════════════
console.log('\n▪ (c) ÂM · Forbidden.tsx does not reference the deleted tripwire');

assert(
  !/access-alert|recordProbe|recordRoleEscalation|dispatchSecurityAlert/.test(forbiddenSrc),
  '(c-1) Forbidden.tsx has zero tripwire references',
);

console.log(`\n${fail === 0 ? '✅' : '❌'} K-WHITEWASH Block 1 · ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
