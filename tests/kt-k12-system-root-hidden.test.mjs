// K12 · system-root hiding machinery — INVERTED for K-WHITEWASH Block 5.
//
// History: this guard used to prove the hidden `system-root` workspace was hidden
// from every session (D97 · D464 Block 2a). Block 5 (D469) DELETES that workspace
// and D458/D464 remove the whole hiding machinery, so the guard is inverted the
// same way Block 3 inverted kt-k1c-system-audit: it now proves the machinery is
// GONE and that the surviving cookie-validation invariant still holds.
//
// Asserts:
//   (a) the workspace-visibility.mjs module + its sidecar no longer exist.
//   (b) SYSTEM_ROOT_SLUG is gone from lpp-token.ts and no src file imports the
//       deleted module or references the hiddenSlug filter.
//   (c) no quoted 'system-root' literal survives anywhere under src/.
//   (d) pickEffectiveWorkspace has the collapsed signature ({cookieWsId,
//       memberships}) and still validates the cookie against real memberships
//       with the real membership role (D470 · no wsRole override, no hiddenSlug).

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// The surviving pure helper (RULE 8d — import, don't mirror).
import { pickEffectiveWorkspace } from '../src/lib/effective-workspace.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

let pass = 0, fail = 0;
function ok(m)  { console.log(`  ✓ ${m}`); pass++; }
function bad(m) { console.log(`  ✗ ${m}`); fail++; process.exitCode = 1; }
function assert(cond, msg) { cond ? ok(msg) : bad(msg); }

console.log('\n▶ kt/K12 · system-root hiding machinery REMOVED (Block 5 · D469)');

// ─── (a) the hiding module is deleted ────────────────────────────────────────
console.log('\n▪ (a) workspace-visibility module deleted');
assert(
  !existsSync(join(ROOT, 'src/lib/workspace-visibility.mjs')),
  '(a1) src/lib/workspace-visibility.mjs no longer exists',
);
assert(
  !existsSync(join(ROOT, 'src/lib/workspace-visibility.d.mts')),
  '(a2) src/lib/workspace-visibility.d.mts no longer exists',
);

// ─── (b) SYSTEM_ROOT_SLUG + hiddenSlug machinery gone from src ────────────────
console.log('\n▪ (b) SYSTEM_ROOT_SLUG + hiddenSlug references removed from src');

function walkSrc(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walkSrc(p, acc);
    else if (/\.(tsx?|mjs|d\.mts)$/.test(name)) acc.push(p);
  }
  return acc;
}

const SRC_DIR = join(ROOT, 'src');
// Generated atlas artifacts regenerate from source in T7; exclude from source scans.
const GENERATED_RE = /src[\\/]lib[\\/]pandora[\\/]atlas/;
const srcFiles = walkSrc(SRC_DIR).filter((p) => !GENERATED_RE.test(p));

const lppToken = readFileSync(join(ROOT, 'src/lib/lpp-token.ts'), 'utf8');
assert(
  !/\bSYSTEM_ROOT_SLUG\b/.test(lppToken),
  '(b1) lpp-token.ts no longer exports SYSTEM_ROOT_SLUG',
);

const importViolations = [];
const hiddenSlugViolations = [];
for (const abs of srcFiles) {
  const rel = relative(ROOT, abs).replace(/\\/g, '/');
  const src = readFileSync(abs, 'utf8');
  if (/from\s+['"][^'"]*workspace-visibility(\.mjs)?['"]/.test(src)) importViolations.push(rel);
  if (/\bhiddenSlug\b/.test(src) || /\bSYSTEM_ROOT_SLUG\b/.test(src)) hiddenSlugViolations.push(rel);
}
assert(
  importViolations.length === 0,
  `(b2) no src file imports workspace-visibility (found: ${importViolations.join(' · ') || '(none)'})`,
);
assert(
  hiddenSlugViolations.length === 0,
  `(b3) no src file references hiddenSlug / SYSTEM_ROOT_SLUG (found: ${hiddenSlugViolations.join(' · ') || '(none)'})`,
);

// ─── (c) no quoted 'system-root' literal survives under src/ ──────────────────
console.log('\n▪ (c) no \'system-root\' literal in src');
const LITERAL_RE = /['"]system-root['"]/;
const literalViolations = [];
for (const abs of srcFiles) {
  const src = readFileSync(abs, 'utf8');
  if (LITERAL_RE.test(src)) literalViolations.push(relative(ROOT, abs).replace(/\\/g, '/'));
}
assert(
  literalViolations.length === 0,
  `(c1) 0 file carries a 'system-root' literal (found: ${literalViolations.join(' · ') || '(none)'})`,
);

// ─── (d) surviving invariant: cookie validated against real memberships ───────
// The elevated/hiddenSlug branch is gone; both former branches collapsed into a
// single membership-scoped path. Cookie spoof to a non-member ⇒ fall back to the
// default membership with its REAL role (D470 · never a wsRole override).
console.log('\n▪ (d) pickEffectiveWorkspace validates cookie against real memberships');
{
  const memberships = [
    { workspace: { id: 2, slug: 'ck-team' }, role: 'FOUNDER', isDefault: true },
    { workspace: { id: 3, slug: 'group-b' }, role: 'LEADER', isDefault: false },
  ];
  // Cookie points at ws 99 — not a member ⇒ fall back to default membership ws-2.
  const spoof = pickEffectiveWorkspace({ cookieWsId: 99, memberships });
  assert(
    spoof.wsId === 2 && spoof.wsRole === 'FOUNDER',
    `(d1) cookie ws-99 (non-member) ⇒ default membership ws-2 with REAL role FOUNDER (got ${spoof.wsId}/${spoof.wsRole})`,
  );
  // Cookie points at ws-3 (member, LEADER) ⇒ that ws with its real role.
  const match = pickEffectiveWorkspace({ cookieWsId: 3, memberships });
  assert(
    match.wsId === 3 && match.wsRole === 'LEADER',
    `(d2) cookie ws-3 (member, LEADER) ⇒ ws-3 with wsRole=LEADER (got ${match.wsId}/${match.wsRole})`,
  );
  // No membership ⇒ null (deny fail-safe), never a raw cookie value.
  const none = pickEffectiveWorkspace({ cookieWsId: 99, memberships: [] });
  assert(
    none.wsId === null && none.wsRole === null,
    `(d3) 0 memberships ⇒ { wsId:null, wsRole:null } (deny fail-safe · not raw cookie 99) (got ${none.wsId}/${none.wsRole})`,
  );
  // Sanity: the signature no longer accepts hiddenSlug — passing it is ignored, not filtered.
  const ignored = pickEffectiveWorkspace({ cookieWsId: 2, memberships, hiddenSlug: 'system-root', isElevated: true });
  assert(
    ignored.wsId === 2 && ignored.wsRole === 'FOUNDER',
    `(d4) stray hiddenSlug/isElevated args are inert — cookie ws-2 still resolves to real role (got ${ignored.wsId}/${ignored.wsRole})`,
  );
}

console.log('');
console.log('==================================');
console.log(`  ${pass} pass · ${fail} fail`);
if (fail > 0) process.exit(1);
